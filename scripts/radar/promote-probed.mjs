/**
 * 把「已实测跑通」的项目在 registry 里强制保 A 档。
 *
 *   node scripts/radar/promote-probed.mjs
 *
 * 为什么需要这个独立脚本（而不是只靠 gate.mjs）：
 *   1. gate.mjs 只遍历 enriched.json 里的项目；手工导入的实测项目
 *      （sentry / mongodb / context7 / notion / obsidian）爬虫没抓到哪里，
 *      根本不流经 gate，tier 一直是旧值。
 *   2. git rebase / pull 用远端 registry 覆盖本地后，tier 又回到 Actions
 *      上一轮算出的值（可能已经被上限或质量分降级）。
 *   3. emit.mjs 里有一段同样的兜底，但它只在 Actions 跑流水线时执行，
 *      本地手工构建不会触发。
 *
 * 所以：凡是从远端同步过 registry、或者要本地构建发布，先跑一次这个。
 *
 * 判定口径 = 与 probeOf 完全一致：
 *   lab 里 ok && exact_tokens 存在 → 已实测
 *   repo.full_name 命中（含 REPO_ALIAS 里仓库改名的情况）→ 就是它
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data/registry.json');
const LAB = path.join(ROOT, 'data/lab.json');

/** 与 src/lib/registry.ts 的 REPO_ALIAS 保持同步 */
const REPO_ALIAS = {
  'github/github-mcp-server': 'modelcontextprotocol/server-github',
  'getsentry/toolkit': 'getsentry/sentry-mcp',
};

const dryRun = process.argv.includes('--dry-run');

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
const lab = JSON.parse(fs.readFileSync(LAB, 'utf8'));

const probed = new Set(
  (lab.samples ?? [])
    .filter((s) => s?.ok && s?.exact_tokens)
    .map((s) => String(s.repo ?? '').toLowerCase())
    .filter(Boolean)
);

const hits = (fullName) => {
  const k = String(fullName ?? '').toLowerCase();
  return probed.has(k) || probed.has(REPO_ALIAS[k] ?? '');
};

let promoted = 0;
const promotedList = [];

for (const p of reg.projects) {
  if (!hits(p.repo?.full_name)) continue;
  if (p.gate.tier !== 'A' || !p.gate.passed) {
    promotedList.push({
      name: p.repo.full_name,
      from: p.gate.tier,
      passed: p.gate.passed,
    });
    p.gate.tier = 'A';
    p.gate.passed = true;
    if (!p.gate.reasons.includes('probed')) p.gate.reasons.push('probed');
    promoted++;
  }
}

const tierCount = (t) => reg.projects.filter((x) => x.gate?.tier === t).length;
reg.counts = {
  total: reg.projects.length,
  tier_a: tierCount('A'),
  tier_b: tierCount('B'),
  pending: tierCount('C'),
};

if (!dryRun) {
  fs.writeFileSync(REG, JSON.stringify(reg, null, 2));
}

console.log(`lab 已实测: ${probed.size} 个`);
console.log(`registry: ${reg.projects.length} 个 · A ${reg.counts.tier_a} / B ${reg.counts.tier_b} / C ${reg.counts.pending}`);

if (promoted) {
  console.log(`\n${dryRun ? '[dry-run] 待升 A' : '✓ 升 A'} ${promoted} 个：`);
  promotedList.forEach((x) => console.log(`  ${x.name.padEnd(44)} ${x.from} → A   (passed ${x.passed} → true)`));
} else {
  console.log('\n○ 所有实测项目都已是 A 档，无需修改');
}

// 一致性自检：registry 里还有没有已实测但非 A 的
const stillBad = reg.projects.filter((p) => hits(p.repo?.full_name) && p.gate.tier !== 'A');
if (stillBad.length) {
  console.log(`\n✗ 仍有 ${stillBad.length} 个实测项目不在 A 档：`);
  stillBad.forEach((p) => console.log(`  ${p.repo.full_name} (${p.gate.tier})`));
  process.exit(1);
}
console.log('\n✓ 一致性检查通过：所有实测项目的 tier 都是 A');
