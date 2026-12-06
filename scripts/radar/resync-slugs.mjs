#!/usr/bin/env node
/**
 * 用 slugify(full_name) 重算 registry 的 slug，修复"迁移后被 emit 覆盖"的问题。
 *
 * 背景：slug 迁移脚本改的是 registry + i18n 文件名，但 `emit.mjs` 会从
 * `gated.json` 读 slug 并整体重写 registry —— gated.json 是抓取产物，里面还是旧 slug，
 * 于是重跑 emit 就把 registry 打回了迁移前状态，而 i18n 文件名已经是新的，
 * 结果 98 个项目读不到摘要 → 被判薄页 → 从 sitemap 里消失。
 *
 * 这个脚本以「slugify(仓库全名)」为唯一真相重新对齐，幂等。
 *
 *   node scripts/radar/resync-slugs.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const I18N = path.join(ROOT, 'data', 'i18n');
const LANGS = ['zh', 'en', 'ja', 'ko'];
const DRY = process.argv.includes('--dry');

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));

let changed = 0;
let renamed = 0;
const report = [];

for (const p of reg.projects) {
  const next = slugify(p.repo.full_name);
  if (next === p.slug) continue;

  const oldSlug = p.slug;
  // i18n 文件名按新 slug 对齐（如果旧文件名还在，改过来）
  for (const lang of LANGS) {
    const oldFile = path.join(I18N, `${oldSlug}.${lang}.json`);
    const newFile = path.join(I18N, `${next}.${lang}.json`);
    if (!fs.existsSync(oldFile)) continue;
    if (fs.existsSync(newFile)) continue;
    if (!DRY) fs.renameSync(oldFile, newFile);
    renamed++;
  }

  p.slug = next;
  changed++;
  if (report.length < 5) report.push(`${oldSlug} → ${next}`);
}

if (!DRY) fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

console.log(`slug 校正 ${changed} 个${DRY ? '（dry）' : ''}，i18n 重命名 ${renamed} 个`);
report.forEach((r) => console.log(`  ${r}`));

// 校验：每个项目都能读到 zh 摘要
let miss = 0;
for (const p of reg.projects) {
  if (!fs.existsSync(path.join(I18N, `${p.slug}.zh.json`))) miss++;
}
console.log(`缺 zh 摘要的项目: ${miss} / ${reg.projects.length}`);
