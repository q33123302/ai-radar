#!/usr/bin/env node
/**
 * 自检 —— 验证整个站点的两条命门，不需要网络、不需要 token、不碰 data/。
 *
 *   node scripts/radar/selftest.mjs
 *
 * 为什么必须有：四道门和幻觉校验是这套站能不能活的关键。写错了不会报错，
 * 只会安静地放出 8,000 个薄页然后被 Google 判 Scaled Content Abuse。
 * 这里的 fixture 就是「该拦的必须拦住、该放的必须放行」的最小集合。
 */

import assert from 'node:assert/strict';
import {
  evaluate,
  assignTiers,
  quoteIsGrounded,
  summaryTooShort,
  daysSince,
  README_MIN,
} from './gates.mjs';
import { estimateVram, detectQuantization, toModelEntry } from './hf.mjs';
import { extractConfig, detectSecurity, detectTransport, detectCategory } from './lib.mjs';
import { githubQueries, withWindow, huggingfaceDays, DEFAULT_GITHUB_QUERIES, DEFAULT_HF_DAYS } from './sources.mjs';

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fail++;
    failures.push({ name, message: e.message });
    console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`);
  }
}

const NOW = Date.parse('2026-12-05T00:00:00Z');
const iso = (daysAgo) => new Date(NOW - daysAgo * 86400000).toISOString();

/** 一个「该通过」的基准项目 */
function goodProject(over = {}) {
  return {
    id: 1,
    full_name: 'acme/good-server',
    stars: 120,
    description: 'A production-ready MCP server that exposes filesystem tools to AI agents safely.',
    topics: ['mcp', 'mcp-server'],
    created_at: iso(300),
    pushed_at: iso(3),
    readme_len: 3200,
    readme_head: '## Installation\n\n```bash\nnpx -y @acme/good-server\n```\n\n## Usage\n...',
    configs: [{ client: 'claude-desktop', format: 'json', snippet: '{"mcpServers":{}}' }],
    commands: [{ label: 'npx', cmd: 'npx -y @acme/good-server' }],
    ...over,
  };
}

console.log('\n── 四道准入门 ──');

test('基准项目应通过全部四道门', () => {
  const g = evaluate(goodProject(), NOW);
  assert.equal(g.passed, true);
  assert.deepEqual(g.reasons.sort(), ['active', 'config', 'readme', 'substance']);
});

test('门 1 拦住：README 不足 1500 字', () => {
  const g = evaluate(goodProject({ readme_len: README_MIN - 1 }), NOW);
  assert.equal(g.checks.readme, false);
  assert.equal(g.passed, false);
});

test('门 1 拦住：README 够长但没有安装/配置段，也没有可执行命令', () => {
  const g = evaluate(
    goodProject({ readme_head: '这是一个很长的纯文字说明，没有任何安装章节。'.repeat(60), commands: [], configs: [] }),
    NOW
  );
  assert.equal(g.checks.readme, false);
});

test('门 1 放行：没有安装章节但有可执行命令', () => {
  const g = evaluate(goodProject({ readme_head: '纯说明文字'.repeat(200) }), NOW);
  assert.equal(g.checks.readme, true, '有 commands 时应放行');
});

test('门 2 拦住：零 star 且不新且不活跃', () => {
  const g = evaluate(
    goodProject({ stars: 0, created_at: iso(400), pushed_at: iso(200) }),
    NOW
  );
  assert.equal(g.checks.active, false);
});

test('门 2 放行：新项目 3 star / 7 天内', () => {
  const g = evaluate(goodProject({ stars: 3, created_at: iso(2), pushed_at: iso(1) }), NOW);
  assert.equal(g.checks.active, true);
});

test('门 2 放行：5 star + 60 天内提交', () => {
  const g = evaluate(goodProject({ stars: 5, created_at: iso(400), pushed_at: iso(30) }), NOW);
  assert.equal(g.checks.active, true);
});

test('门 2 拦住：5 star 但 61 天没提交', () => {
  const g = evaluate(goodProject({ stars: 5, created_at: iso(400), pushed_at: iso(61) }), NOW);
  assert.equal(g.checks.active, false);
});

test('门 3 拦住：description 太短', () => {
  const g = evaluate(goodProject({ description: 'A tool.' }), NOW);
  assert.equal(g.checks.substance, false);
});

test('门 3 拦住：description 够长但 topics 不匹配', () => {
  // 新规则下「有真实 mcpServers 配置块」可作为放行依据，所以这个用例要去掉 configs，
  // 模拟一个真·webpack 插件（无 MCP 配置、名字与 topics 都不含 AI 词）
  const g = evaluate(
    goodProject({
      full_name: 'acme/webpack-bundler',
      topics: ['webpack', 'bundler'],
      description: 'A bundler plugin for frontend build pipelines.',
      configs: [],
    }),
    NOW
  );
  assert.equal(g.checks.substance, false);
});

test('门 4 拦住：没有任何可解析配置', () => {
  const g = evaluate(goodProject({ configs: [], commands: [] }), NOW);
  assert.equal(g.checks.config, false);
  assert.equal(g.passed, false);
});

console.log('\n── 分档 ──');

test('Top N 直升 A 档，即使 star 不够', () => {
  const items = Array.from({ length: 25 }, (_, i) => ({
    id: i,
    stars: 5,
    gate: { passed: true, score: 50 },
  }));
  const out = assignTiers(items, { topN: 20 });
  assert.equal(out.filter((x) => x.gate.tier === 'A').length, 20);
});

test('未过门的一律 C 档', () => {
  const out = assignTiers([{ id: 1, stars: 9999, gate: { passed: false, score: 99 } }]);
  assert.equal(out[0].gate.tier, 'C');
});

console.log('\n── 摘要幻觉校验 ──');

const README = 'This repository contains reference implementations for MCP servers, including filesystem, git and fetch.';

test('原文逐字引用 → 通过', () => {
  assert.equal(quoteIsGrounded('reference implementations for MCP servers', README), true);
});

test('改一个词（filesystems）→ 拒绝', () => {
  assert.equal(quoteIsGrounded('reference implementations for MCP filesystems', README), false);
});

test('空引用 → 拒绝', () => {
  assert.equal(quoteIsGrounded('', README), false);
});

test('过短的引用（<15 字）→ 拒绝，防止偷懒绕过', () => {
  assert.equal(quoteIsGrounded('MCP servers', README), false);
});

test('大小写与空白不敏感', () => {
  assert.equal(quoteIsGrounded('REFERENCE   IMPLEMENTATIONS FOR MCP SERVERS', README), true);
});

console.log('\n── 薄页阈值 ──');

test('中文摘要 90 字 → 不薄', () => {
  const body = '这是一个用于测试的摘要'.repeat(10);
  assert.equal(summaryTooShort(body, '', [], 'zh'), false);
});

test('中文摘要 30 字 → 判薄', () => {
  assert.equal(summaryTooShort('很短'.repeat(10), '', [], 'zh'), true);
});

test('英文 180 字符 → 判薄（英文阈值 200）', () => {
  assert.equal(summaryTooShort('a'.repeat(180), '', [], 'en'), true);
});

test('同样 180 字符给中文 → 不薄（阈值 80）', () => {
  assert.equal(summaryTooShort('中'.repeat(180), '', [], 'zh'), false);
});

console.log('\n── HuggingFace 量化与显存估算（二期）──');

test('GGUF 标记识别', () => {
  assert.equal(detectQuantization({ id: 'x/qwen-7b-gguf', tags: ['gguf'] }), 'GGUF');
});

test('AWQ 标记识别', () => {
  assert.equal(detectQuantization({ id: 'x/qwen-7b-awq', tags: [] }), 'AWQ 4-bit');
});

test('无标记 → null（不猜）', () => {
  assert.equal(detectQuantization({ id: 'x/plain-model', tags: ['text-generation'] }), null);
});

test('7B BF16 显存估算落在 13–17 GB', () => {
  const v = estimateVram({ safetensors: { total: 7e9 }, id: 'x/7b', tags: ['bf16'] });
  assert.ok(v.minVramGb >= 13 && v.minVramGb <= 17, `实得 ${v.minVramGb}`);
  assert.equal(v.quantization, 'BF16');
  assert.equal(v.quantizationAssumed, false);
});

test('7B GGUF 显存估算落在 3–5 GB', () => {
  const v = estimateVram({ safetensors: { total: 7e9 }, id: 'x/7b-gguf', tags: ['gguf'] });
  assert.ok(v.minVramGb >= 3 && v.minVramGb <= 5, `实得 ${v.minVramGb}`);
});

test('无参数量 → null（不编造）', () => {
  assert.equal(estimateVram({ id: 'x/unknown', tags: [] }), null);
});

test('参数量格式化：70B', () => {
  const v = estimateVram({ safetensors: { total: 70e9 }, id: 'x/70b', tags: ['bf16'] });
  assert.equal(v.paramsHuman, '70B');
});

test('slug 生成：大写与下划线归一', () => {
  const e = toModelEntry({ id: 'Qwen/Qwen2.5_7B-Instruct', createdAt: '2026-01-01T00:00:00Z', safetensors: { total: 7e9 }, tags: ['bf16'] });
  assert.equal(e.slug, 'qwen-qwen2-5-7b-instruct');
});

console.log('\n── README 解析器（真实世界踩过的坑）──');

test('尾逗号 JSON 能解析（exa-labs README 的真实写法）', () => {
  const md = '```json\n{\n  "mcpServers": {\n    "exa": {\n      "url": "https://mcp.exa.ai/mcp",\n    }\n  }\n}\n```';
  const r = extractConfig(md);
  assert.equal(r.configs.length, 1, '尾逗号不该导致整块丢弃');
  assert.ok(r.configs[0].snippet.includes('mcp.exa.ai'));
});

test('连续解析多个 README 不泄漏正则 lastIndex', () => {
  const md = '```json\n{"mcpServers":{"a":{}}}\n```';
  for (let i = 0; i < 5; i++) {
    const r = extractConfig(md);
    assert.equal(r.configs.length, 1, `第 ${i + 1} 次调用漏抓了`);
  }
});

test('无 mcpServers 的普通 JSON 块不收', () => {
  const r = extractConfig('```json\n{"name":"x","version":"1.0.0"}\n```');
  assert.equal(r.configs.length, 0);
});

test('安全标记：配置块 env 里有 API_KEY → true', () => {
  const md = '```json\n{"mcpServers":{"x":{"command":"npx","env":{"EXA_API_KEY":"k"}}}}\n```';
  const s = detectSecurity(md, extractConfig(md));
  assert.equal(s.needs_api_key, true);
});

test('安全标记：零配置项目不因正文提到 api key 就误判', () => {
  const md = 'Playwright MCP runs locally. No API key needed. Some other tools require an API key.';
  const s = detectSecurity(md, { configs: [], commands: [] });
  assert.equal(s.needs_api_key, false, '应识别 "No API key needed" 而不是被后半句带偏');
});

test('传输方式：配置块有 url + streamable-http → http', () => {
  const md = '```json\n{"mcpServers":{"x":{"type":"streamable-http","url":"https://x/mcp"}}}\n```';
  assert.deepEqual(detectTransport(md, extractConfig(md)), ['http']);
});

test('传输方式：配置块有 command → stdio', () => {
  const md = '```json\n{"mcpServers":{"x":{"command":"npx","args":["-y","x"]}}}\n```';
  assert.deepEqual(detectTransport(md, extractConfig(md)), ['stdio']);
});

test('分类：supabase 归 data 不归 dev-tools', () => {
  assert.equal(detectCategory(['supabase', 'database', 'postgres'], ''), 'data');
});

test('分类：exa 归 search', () => {
  assert.equal(detectCategory(['search', 'web-search'], ''), 'search');
});

test('分类：无匹配归 other，不硬塞 dev-tools', () => {
  assert.equal(detectCategory([], 'A tiny utility.'), 'other');
});

console.log('\n── 抓取源（后台配置 → 脚本查询）──');

test('无配置时回退到内置 6 个查询', () => {
  const qs = githubQueries('2026-11-05', []);
  assert.equal(qs.length, DEFAULT_GITHUB_QUERIES.length);
  assert.ok(qs.every((q) => q.q.includes('created:>') || q.q.includes('pushed:>')));
});

test('有配置时按 kind 分发，忽略 huggingface 源', () => {
  const qs = githubQueries('2026-11-05', [
    { id: 'a', kind: 'github', query: 'topic:mcp-server', enabled: true },
    { id: 'b', kind: 'huggingface', days: 7, enabled: true },
  ]);
  assert.equal(qs.length, 1);
  assert.equal(qs[0].id, 'a');
  assert.equal(qs[0].q, 'topic:mcp-server created:>2026-11-05');
});

test('禁用的源不参与抓取', () => {
  const qs = githubQueries('2026-11-05', [
    { id: 'a', kind: 'github', query: 'topic:mcp', enabled: false },
  ]);
  assert.equal(qs.length, DEFAULT_GITHUB_QUERIES.length, '全禁用时应回退内置默认');
});

test('用户已写时间窗口时不重复追加', () => {
  assert.equal(withWindow('topic:x created:>2026-01-01', 'created', '2026-11-05'), 'topic:x created:>2026-01-01');
  assert.equal(withWindow('topic:x pushed:>2026-01-01', 'created', '2026-11-05'), 'topic:x pushed:>2026-01-01');
});

test('window=pushed 用 pushed 字段', () => {
  assert.equal(withWindow('topic:x stars:>=20', 'pushed', '2026-11-05'), 'topic:x stars:>=20 pushed:>2026-11-05');
});

test('window=none 不加时间窗', () => {
  assert.equal(withWindow('topic:x', 'none', '2026-11-05'), 'topic:x');
});

test('projectKind 未指定时从查询猜', () => {
  const qs = githubQueries('2026-11-05', [{ id: 'a', kind: 'github', query: 'topic:agent-skill', enabled: true }]);
  assert.equal(qs[0].kind, 'agent-skill');
});

test('huggingface 天数：有配置用配置，无配置用默认', () => {
  assert.equal(huggingfaceDays([{ id: 'h', kind: 'huggingface', days: 30, enabled: true }]), 30);
  assert.equal(huggingfaceDays([]), DEFAULT_HF_DAYS);
  assert.equal(huggingfaceDays([{ id: 'h', kind: 'huggingface', days: 'x', enabled: true }]), DEFAULT_HF_DAYS);
});

console.log('\n── 时间工具 ──');

test('daysSince 正确', () => {
  assert.equal(daysSince(iso(3), NOW), 3);
  assert.equal(daysSince(iso(0), NOW), 0);
});

/* ───────────────────────── 汇总 ───────────────────────── */

console.log(`\n${'─'.repeat(44)}`);
if (fail === 0) {
  console.log(`✓ 全部通过：${pass}/${pass + fail}`);
} else {
  console.log(`✗ 失败 ${fail} / 共 ${pass + fail}`);
  for (const f of failures) console.log(`  · ${f.name}\n    ${f.message}`);
  process.exit(1);
}
