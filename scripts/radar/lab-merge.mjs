#!/usr/bin/env node
/**
 * 把 data/lab/<slug>.json 合并成 data/lab.json（页面读取用）。
 *
 * probe-mcp.mjs 每个项目写一个文件（便于增量探测、单项目重跑），
 * 页面只需要一个汇总。这里负责合并 + 排序 + 统计。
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

// 排序：成功的在前，再按 star 降序（页面需要「值得看」在第一屏）
const regPath = path.join(DATA, 'registry.json');
const stars = {};
if (fs.existsSync(regPath)) {
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
  for (const p of reg.projects) stars[p.slug] = p.metrics.stars;
}
samples.sort((a, b) => {
  if (a.ok !== b.ok) return a.ok ? -1 : 1;
  return (stars[b.slug] ?? 0) - (stars[a.slug] ?? 0);
});

const okCount = samples.filter((s) => s.ok).length;
const withTools = samples.filter((s) => typeof s.real_tool_count === 'number');

const summary = {
  total: samples.length,
  ok: okCount,
  failed: samples.length - okCount,
  /** 实测 vs README 自述的比值统计，用于暴露「README 不可信」 */
  countMismatch: withTools.filter((s) => s.readme_tool_count != null && s.real_tool_count !== s.readme_tool_count).length,
  avgTokensPerTool: (() => {
    const ratios = withTools
      .filter((s) => s.real_tool_count > 0 && s.approx_tokens)
      .map((s) => s.approx_tokens / s.real_tool_count);
    if (!ratios.length) return null;
    return Math.round(ratios.reduce((a, b) => a + b, 0) / ratios.length);
  })(),
};

fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      schema: 2,
      method: 'initialize + tools/list（真机 JSON-RPC 握手，非 README 解析）',
      summary,
      samples,
    },
    null,
    2
  )
);

console.log(`合并 ${samples.length} 条实测 → data/lab.json`);
console.log(`  成功 ${summary.ok} · 失败 ${summary.failed} · 与 README 自述不一致 ${summary.countMismatch} 条`);
console.log(`  实测平均 ${summary.avgTokensPerTool ?? '?'} token/tool`);
for (const s of samples) {
  const r = s.readme_tool_count != null ? ` (README ${s.readme_tool_count})` : '';
  console.log(`  ${s.ok ? '✅' : '❌'} ${String(s.repo).padEnd(34)} tools=${s.real_tool_count ?? '-'}${r}  ${s.elapsed_ms}ms`);
}
