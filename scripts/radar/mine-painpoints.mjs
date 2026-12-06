#!/usr/bin/env node
/**
 * 选题挖掘器：从 GitHub Issues 抓真实痛点。
 *
 * 为什么值得做：自己猜关键词是拍脑袋，而 Issue 里「用户真的卡在哪」是现成答案。
 * 一条被几十人 reaction 的 issue，就是一个确定有搜索量的问题。
 *
 * 抓法：GitHub Search API（认证后 30 req/min，够用）。
 * 按「痛点关键词 × 高 star 仓库」组合搜，按 reactions 排序看哪些痛苦最普遍。
 *
 *   node scripts/radar/mine-painpoints.mjs
 *   node scripts/radar/mine-painpoints.mjs --limit=10
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'data', 'painpoints.json');

const TOKEN = process.env.GITHUB_TOKEN ?? '';
const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);
const PER_QUERY = Number(argv.limit ?? 15);

/**
 * 查询设计：每个查询对应一类「搜索意图」，抓到的问题直接映射成页面类型。
 *
 * 注意 GitHub Search 的语法：空格 = AND，`OR` 必须大写。第一版写成
 * `mcp "too many tools" OR "tool limit" OR "context window"` 命中了 154 万条 ——
 * OR 把「不含 mcp」的 issue 全放进来了。现在每条都以 `mcp` 开头做强制关联，
 * 并用 `in:title` 收窄到标题命中（标题命中 = 这个问题本身就很典型）。
 */
const QUERIES = [
  {
    id: 'too-many-tools',
    intent: '工具太多 / 上下文被污染',
    q: 'mcp tools "too many" in:title type:issue',
    page: 'lab',
    pageDesc: '实测「装 N 个 MCP 后上下文剩多少」',
  },
  {
    id: 'config-error',
    intent: '配置写错 / 不生效',
    q: 'mcp config "not working" in:title type:issue',
    page: 'faq',
    pageDesc: '各客户端配置常见错误排查表',
  },
  {
    id: 'toml-codex',
    intent: 'Codex TOML 写法',
    q: 'codex mcp toml in:title type:issue',
    page: 'convert',
    pageDesc: 'Codex TOML ↔ JSON 互转 + 字段差异',
  },
  {
    id: 'token-cost',
    intent: 'Token 占用 / 响应变慢',
    q: 'mcp token in:title type:issue',
    page: 'token',
    pageDesc: '实测各 MCP 精确 token 占用',
  },
  {
    id: 'windows',
    intent: 'Windows 下跑不起来',
    q: 'mcp windows in:title type:issue',
    page: 'faq',
    pageDesc: 'Windows 下 npx/cmd 启动 MCP 踩坑',
  },
  {
    id: 'vs-choice',
    intent: '两个工具选哪个',
    q: 'mcp "vs" in:title type:issue',
    page: 'vs',
    pageDesc: '同赛道真实对比页',
  },
  {
    id: 'auth-env',
    intent: '缺 API Key / 环境变量',
    q: 'mcp "api key" in:title type:issue',
    page: 'faq',
    pageDesc: '需要 Key 的 MCP 清单 + 配置模板',
  },
  {
    id: 'client-diff',
    intent: '不同客户端配置不通用',
    q: 'mcp cursor config in:title type:issue',
    page: 'convert',
    pageDesc: '四客户端配置格式差异表',
  },
  {
    id: 'install-fail',
    intent: '安装失败 / 启动就退',
    q: 'mcp "failed to" OR "cannot connect" in:title type:issue',
    page: 'faq',
    pageDesc: 'MCP 启动失败排查清单',
  },
  {
    id: 'context-limit',
    intent: '上下文超限报错',
    q: 'mcp context in:title type:issue',
    page: 'token',
    pageDesc: '上下文预算规划 + 精简组合',
  },
];

const H = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'ai-radar-painpoint-miner',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(q) {
  const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=reactions&order=desc&per_page=${PER_QUERY}`;
  const r = await fetch(url, { headers: H });
  if (!r.ok) {
    const t = await r.text();
    return { error: `${r.status} ${t.slice(0, 200)}`, items: [] };
  }
  const j = await r.json();
  return { total: j.total_count, items: j.items ?? [] };
}

const results = [];

for (const spec of QUERIES) {
  console.log(`\n── ${spec.intent} ──`);
  const { total, items, error } = await search(spec.q);
  if (error) {
    console.log(`  ✗ ${error}`);
    await sleep(4000);
    continue;
  }
  console.log(`  命中 ${total} 条 issue，取前 ${items.length}`);

  const picked = items
    .map((it) => ({
      title: it.title,
      url: it.html_url,
      repo: it.repository_url?.replace('https://api.github.com/repos/', '') ?? '',
      comments: it.comments,
      reactions: it.reactions?.total_count ?? 0,
      state: it.state,
      created: it.created_at?.slice(0, 10),
    }))
    .sort((a, b) => b.reactions - a.reactions);

  picked.slice(0, 6).forEach((p) => {
    console.log(`  [${String(p.reactions).padStart(3)}★ ${String(p.comments).padStart(2)}💬] ${p.title.slice(0, 70)}`);
  });

  results.push({ ...spec, total, issues: picked });

  // Search API 限速 30/min —— 每条间隔 2.5 秒足够稳
  await sleep(2500);
}

const out = {
  generated_at: new Date().toISOString(),
  method: 'GitHub Search API（按 reactions 排序，取真实高频痛点）',
  authenticated: Boolean(TOKEN),
  queries: results,
  /** 按页型汇总：哪些问题可以直接做成页面 */
  byPage: results.reduce((m, r) => {
    const k = r.page;
    m[k] ??= [];
    m[k].push({
      intent: r.intent,
      total: r.total,
      topIssues: r.issues.slice(0, 5).map((i) => ({ title: i.title, url: i.url, reactions: i.reactions })),
      pageDesc: r.pageDesc,
    });
    return m;
  }, {}),
};

fs.writeFileSync(OUT, JSON.stringify(out, null, 2));

console.log('\n\n════════ 按页型汇总 ════════');
for (const [page, items] of Object.entries(out.byPage)) {
  const sum = items.reduce((s, x) => s + (x.total ?? 0), 0);
  console.log(`\n/${page}/  相关 issue 共 ${sum} 条`);
  items.forEach((x) => console.log(`  · ${x.intent}（${x.total}）→ ${x.pageDesc}`));
}

console.log(`\n→ ${OUT}`);
