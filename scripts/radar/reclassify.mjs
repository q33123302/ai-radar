#!/usr/bin/env node
/**
 * 对存量项目重跑分类（只更新 category 字段，不动 URL）。
 *
 * 背景：detectCategory 的规则刚扩充（dev-tools 收 MCP 网关/代码索引、
 * productivity 收 markdown/office/wiki、data 收 memory/知识图谱等），
 * 但那只作用于**新抓**的项目，存量 316 个仍按旧规则分。
 * 结果就是 other 还压着 mcphub / OpenMetadata / forma / clara 这些好项目。
 *
 * 只改 category 字段：`/p/{owner}--{repo}/` 的 slug 不变，所以不影响已建索引，
 * 也不用重定向。
 *
 *   node scripts/radar/reclassify.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';
import { detectCategory } from './lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const DRY = process.argv.includes('--dry');

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));

/**
 * registry 里没存 description，但 gated.json 有（1117 条全覆盖）。
 * 必须带上 description 重跑 —— 旧分类里相当一部分项目是靠 description 判出来的，
 * 只传 topics 会让它们全部落回 other（实测 dry run 有 14 个 agent → other、12 个 search → other）。
 */
const descByRepo = new Map();
for (const f of ['gated.json', 'enriched.json', 'candidates.json']) {
  const p = path.join(ROOT, 'data', f);
  if (!fs.existsSync(p)) continue;
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  const arr = Array.isArray(j) ? j : (j.items ?? j.projects ?? j.candidates ?? []);
  for (const x of arr) {
    const key = x.full_name ?? x.repo ?? x.name;
    if (key && x.description && !descByRepo.has(key)) descByRepo.set(key, x.description);
  }
}
console.log(`description 索引: ${descByRepo.size} 条（来自 gated/enriched/candidates）\n`);

(() => {
  const changes = [];
  for (const p of reg.projects) {
    const desc = descByRepo.get(p.repo.full_name) ?? '';
    const next = detectCategory(p.tags ?? [], desc);
    if (next !== p.category) {
      changes.push({
        slug: p.slug,
        repo: p.repo.full_name,
        from: p.category,
        to: next,
        hasDesc: Boolean(desc),
        tags: (p.tags ?? []).slice(0, 4),
      });
    }
  }

  const before = {};
  for (const p of reg.projects) before[p.category] = (before[p.category] ?? 0) + 1;
  const moved = new Map(changes.map((c) => [c.slug, c.to]));
  const after = {};
  for (const p of reg.projects) {
    const c = moved.get(p.slug) ?? p.category;
    after[c] = (after[c] ?? 0) + 1;
  }

  console.log(`总 ${reg.projects.length} 个项目，${changes.length} 个分类会变`);
  console.log(`其中无 description 的: ${changes.filter((c) => !c.hasDesc).length} 个\n`);

  const byMove = {};
  for (const c of changes) {
    const k = `${c.from} → ${c.to}`;
    byMove[k] = (byMove[k] ?? 0) + 1;
  }
  Object.entries(byMove)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .forEach(([k, v]) => console.log(`  ${k.padEnd(30)} ${v} 个`));

  console.log('\n=== 从 other 迁出（重点释放）===');
  changes
    .filter((c) => c.from === 'other')
    .slice(0, 30)
    .forEach((c) => console.log(`  ${c.repo.padEnd(38)} → ${c.to.padEnd(12)} ${c.tags.join('/')}`));

  console.log('\n=== 分类分布变化 ===');
  const cats = new Set([...Object.keys(before), ...Object.keys(after)]);
  [...cats].sort((a, b) => (after[b] ?? 0) - (after[a] ?? 0)).forEach((c) => {
    const b = before[c] ?? 0;
    const a = after[c] ?? 0;
    console.log(`  ${c.padEnd(14)} ${String(a).padStart(3)}${b !== a ? `  (原 ${b})` : ''}`);
  });

  if (DRY) {
    console.log('\n[dry run] 未写入');
    return;
  }

  for (const p of reg.projects) {
    const c = changes.find((x) => x.slug === p.slug);
    if (c) p.category = c.to;
  }
  fs.writeFileSync(REG, JSON.stringify(reg, null, 2));
  console.log(`\n✓ 已更新 ${changes.length} 个项目的 category（URL 不变）`);
})();
