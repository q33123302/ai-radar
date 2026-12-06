#!/usr/bin/env node
/**
 * 把 data/lab/<slug>.json 合并成 data/lab.json（页面读取用）。
 *
 * 设计原则：**累计保留，不清空**。
 * 实测是能长期吃搜索流量的资产 —— 每天新测 1–3 个，档案越攒越厚，
 * 而不是每天把昨天的删掉重来。
 *
 * 输出三块：
 *   todayProbed  今天新测的项目（首屏高亮用）
 *   samples      全部累计实测（按最近实测时间倒序）
 *   changes      近期变动（工具数发生变化才算，说明项目迭代了）
 *
 *   node scripts/radar/lab-merge.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'data');
const LAB_DIR = path.join(DATA, 'lab');
const OUT = path.join(DATA, 'lab.json');

if (!fs.existsSync(LAB_DIR)) {
  console.log('data/lab/ 不存在，先跑 probe-mcp.mjs');
  process.exit(0);
}

const today = new Date().toISOString().slice(0, 10);

const files = fs.readdirSync(LAB_DIR).filter((f) => f.endsWith('.json'));
const samples = files
  .map((f) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(LAB_DIR, f), 'utf8'));
    } catch {
      return null;
    }
  })
  .filter(Boolean);

// 排序：最近实测的在前（保证新测的能被看到），同一天内按 star
const regPath = path.join(DATA, 'registry.json');
const stars = {};
if (fs.existsSync(regPath)) {
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
  for (const p of reg.projects) stars[p.slug] = p.metrics.stars;
}
samples.sort((a, b) => {
  const d = String(b.probed_at).localeCompare(String(a.probed_at));
  if (d !== 0) return d;
  return (stars[b.slug] ?? 0) - (stars[a.slug] ?? 0);
});

/** 今天新测（first_probed_at 落在今天，或最近一次探测在今天） */
const todayProbed = samples
  .filter((s) => String(s.probed_at).slice(0, 10) === today)
  .map((s) => s.slug);

/**
 * 近期变动：对比 history 里相邻两次的工具数/状态，有变化才记一条。
 * 这是「越攒越有价值」的核心 —— 用户能看到某个项目从 7 个工具涨到 14 个。
 */
const changes = [];
for (const s of samples) {
  const h = s.history ?? [];
  if (h.length < 2) continue;
  const prev = h[h.length - 2];
  const cur = h[h.length - 1];
  const diffs = [];
  if (prev.real_tool_count !== cur.real_tool_count) {
    diffs.push({ field: 'tools', from: prev.real_tool_count, to: cur.real_tool_count });
  }
  if (prev.ok !== cur.ok) {
    diffs.push({ field: 'status', from: prev.ok ? 'ok' : 'fail', to: cur.ok ? 'ok' : 'fail' });
  }
  if (diffs.length) {
    changes.push({ slug: s.slug, repo: s.repo, at: cur.probed_at, diffs });
  }
}
changes.sort((a, b) => String(b.at).localeCompare(String(a.at)));

const okCount = samples.filter((s) => s.ok).length;
const withTools = samples.filter((s) => typeof s.real_tool_count === 'number');
const summary = {
  total: samples.length,
  ok: okCount,
  failed: samples.length - okCount,
  todayCount: todayProbed.length,
  countMismatch: withTools.filter((s) => s.readme_tool_count != null && s.real_tool_count !== s.readme_tool_count).length,
  avgTokensPerTool: (() => {
    const r = withTools.filter((s) => s.real_tool_count > 0 && s.approx_tokens).map((s) => s.approx_tokens / s.real_tool_count);
    return r.length ? Math.round(r.reduce((a, b) => a + b, 0) / r.length) : null;
  })(),
  firstProbedAt: samples.length ? samples.map((s) => s.first_probed_at ?? s.probed_at).sort()[0] : null,
};

fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      schema: 2,
      method: 'initialize + tools/list（真机 JSON-RPC 握手，非 README 解析）',
      summary,
      todayProbed,
      changes,
      samples,
    },
    null,
    2
  )
);

console.log(`合并 ${samples.length} 条累计实测 → data/lab.json`);
console.log(`  成功 ${summary.ok} · 失败 ${summary.failed} · 今日新测 ${summary.todayCount}`);
console.log(`  README 不符 ${summary.countMismatch} 条 · 平均 ${summary.avgTokensPerTool ?? '?'} token/tool`);
console.log(`  近期变动 ${changes.length} 条`);
for (const s of samples) {
  const r = s.readme_tool_count != null ? `(README ${s.readme_tool_count})` : '';
  const mark = todayProbed.includes(s.slug) ? '🆕' : '  ';
  console.log(`  ${mark} ${s.ok ? '✅' : '❌'} ${String(s.repo).padEnd(32)} tools=${s.real_tool_count ?? '-'}${r}  探测${s.probe_count ?? 1}次`);
}
