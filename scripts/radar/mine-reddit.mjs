#!/usr/bin/env node
/**
 * Reddit 选题挖掘：抓各 MCP/AI 编程客户端社区的高赞帖。
 *
 * 为什么用 Reddit 而不是自己猜：帖子的 score 就是「多少人认同这是痛点」的现成度量。
 * 一个 300 upvote 的「MCP 装多了变慢」帖子，比任何关键词工具都准。
 *
 * 抓法：Reddit 公开 JSON 端点（无需 OAuth），必须带真实 UA，否则 429。
 *   https://www.reddit.com/r/{sub}/top.json?t=week&limit=25
 *
 *   node scripts/radar/mine-reddit.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'data', 'reddit.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

/**
 * 社区清单。
 * mcp/cursor/ClaudeAI 是 MCP 讨论主场，gemini/grok/Antigravity 是 2026 年新增的
 * 高热度 agent 客户端 —— 这些社区里的配置问题与我们 /convert/ /token/ 直接对口。
 */
const SUBS = [
  { sub: 'mcp', why: 'MCP 官方讨论区，配置与工具数问题最集中' },
  { sub: 'ClaudeAI', why: 'Claude Desktop / Code 用户，MCP 配置主场' },
  { sub: 'cursor', why: 'Cursor 用户，mcp.json 与 0 tools 问题' },
  { sub: 'codex', why: 'Codex CLI，config.toml 写法' },
  { sub: 'gemini', why: 'Gemini CLI，settings.json + httpUrl' },
  { sub: 'Antigravity', why: 'Antigravity，新客户端配置差异' },
  { sub: 'grok', why: 'Grok CLI，MCP 支持询问' },
  { sub: 'ClaudeCode', why: 'Claude Code 专项（.mcp.json）' },
  { sub: 'vibecoding', why: '泛 AI 编程，工具选型对比帖多' },
  { sub: 'LocalLLaMA', why: '本地推理 + MCP，token 预算讨论' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];

for (const { sub, why } of SUBS) {
  process.stdout.write(`\n── r/${sub} ── `);
  let data = null;
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    try {
      const r = await fetch(`https://www.reddit.com/r/${sub}/top.json?t=week&limit=25`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
      });
      if (r.status === 429) {
        process.stdout.write('[429 限速，等待] ');
        await sleep(6000);
        continue;
      }
      if (!r.ok) {
        process.stdout.write(`[${r.status}] `);
        break;
      }
      data = await r.json();
    } catch (e) {
      process.stdout.write(`[${String(e.message).slice(0, 30)}] `);
      await sleep(3000);
    }
  }

  if (!data) {
    console.log('跳过');
    results.push({ sub, why, posts: [], error: 'fetch failed' });
    await sleep(2000);
    continue;
  }

  const posts = (data?.data?.children ?? [])
    .map((c) => c.data)
    .filter((d) => d && !d.stickied)
    .map((d) => ({
      title: d.title,
      score: d.score,
      comments: d.num_comments,
      url: `https://reddit.com${d.permalink}`,
      link: d.url_overridden_by_dest ?? null,
      created: new Date(d.created_utc * 1000).toISOString().slice(0, 10),
      flair: d.link_flair_text ?? null,
    }))
    .sort((a, b) => b.score - a.score);

  console.log(`${posts.length} 帖`);
  posts.slice(0, 5).forEach((p) => {
    console.log(`  [${String(p.score).padStart(4)}↑ ${String(p.comments).padStart(3)}💬] ${p.title.slice(0, 62)}`);
  });

  results.push({ sub, why, posts: posts.slice(0, 20) });
  await sleep(2200);
}

/* 跨社区汇总：找出反复出现的主题 */
const KEYWORDS = [
  { id: 'context', re: /context|token|too many tools|slow|lag|bloat/i, intent: '上下文/性能' },
  { id: 'config', re: /config|setup|install|not working|error|crash|fail/i, intent: '配置/安装失败' },
  { id: 'which', re: /\bvs\b|better than|which|recommend|best /i, intent: '选型对比' },
  { id: 'convert', re: /convert|toml|json|migrate|switch to/i, intent: '格式转换' },
  { id: 'windows', re: /windows|wsl|powershell|cmd/i, intent: 'Windows 环境' },
];

const themes = KEYWORDS.map((k) => {
  const hits = [];
  for (const r of results) for (const p of r.posts) if (k.re.test(p.title)) hits.push({ ...p, sub: r.sub });
  hits.sort((a, b) => b.score - a.score);
  return { id: k.id, intent: k.intent, count: hits.length, top: hits.slice(0, 8) };
});

fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      method: 'Reddit 公开 JSON 端点，各社区 top/week 按 score 排序',
      subs: results,
      themes,
    },
    null,
    2
  )
);

console.log('\n\n════════ 跨社区主题 ════════');
for (const t of themes) {
  if (!t.count) continue;
  console.log(`\n${t.intent}（${t.count} 帖）`);
  t.top.slice(0, 4).forEach((p) => console.log(`  [${String(p.score).padStart(4)}↑ r/${p.sub}] ${p.title.slice(0, 58)}`));
}

console.log(`\n→ ${OUT}`);
