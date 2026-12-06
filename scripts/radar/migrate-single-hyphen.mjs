#!/usr/bin/env node
/**
 * 把 registry 里残留的单横杠 slug 统一成 `{owner}--{repo}` 双横杠格式。
 *
 * 背景：`_redirects` 里有 784 条「旧单横杠 → 新双横杠」的 301 规则，
 * 但 registry 里还有 39 个项目的 slug 本身仍是单横杠 —— 于是 sitemap 输出的是
 * 旧格式 URL，访问时被 301 到双横杠地址，而那个地址没有页面 → 404。
 *
 * 这一步做四件事：
 *   1. registry.json 的 slug 字段改成双横杠
 *   2. data/i18n/<旧slug>.<lang>.json 重命名成新 slug
 *   3. 重建 public/_redirects（旧 → 新的 301）
 *   4. 输出 fenced 报告供核对
 *
 *   node scripts/radar/migrate-single-hyphen.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const I18N = path.join(ROOT, 'data', 'i18n');
const REDIR = path.join(ROOT, 'public', '_redirects');
const DRY = process.argv.includes('--dry');

/** 与 lib.mjs 的 slugify 保持一致 */
function slugify(fullName) {
  return fullName.replace('/', '--').replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase();
}

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
const singles = reg.projects.filter((p) => !p.slug.includes('--'));

console.log(`registry ${reg.projects.length} 个项目，单横杠 ${singles.length} 个\n`);

const moves = [];
for (const p of singles) {
  const next = slugify(p.repo.full_name);
  if (next === p.slug) {
    console.log(`  ⚠ ${p.slug} → slugify 结果相同，跳过`);
    continue;
  }
  moves.push({ old: p.slug, next, repo: p.repo.full_name });
}

console.log(`=== 将迁移 ${moves.length} 个 ===`);
moves.slice(0, 12).forEach((m) => console.log(`  ${m.old.padEnd(46)} → ${m.next}`));
if (moves.length > 12) console.log(`  ...还有 ${moves.length - 12} 个`);

if (DRY) {
  console.log('\n[dry run] 未写入');
  process.exit(0);
}

// 1) 改 registry
for (const p of reg.projects) {
  const m = moves.find((x) => x.old === p.slug);
  if (m) p.slug = m.next;
}
fs.writeFileSync(REG, JSON.stringify(reg, null, 2));
console.log(`\n✓ registry 已更新`);

// 2) 重命名 i18n 文件
let renamed = 0;
let missing = 0;
for (const m of moves) {
  for (const lang of ['zh', 'en', 'ja', 'ko']) {
    const from = path.join(I18N, `${m.old}.${lang}.json`);
    const to = path.join(I18N, `${m.next}.${lang}.json`);
    if (!fs.existsSync(from)) {
      missing++;
      continue;
    }
    if (fs.existsSync(to)) fs.unlinkSync(to);
    fs.renameSync(from, to);
    renamed++;
  }
}
console.log(`✓ i18n 重命名 ${renamed} 个文件（缺 ${missing} 个，即原本就没翻译）`);

// 3) 重建 _redirects：保留原有规则 + 追加本次迁移
let existing = '';
try {
  existing = fs.readFileSync(REDIR, 'utf8');
} catch {}

const lines = new Set(existing.split('\n').filter(Boolean));
let added = 0;
for (const m of moves) {
  for (const prefix of ['', '/en', '/ja', '/ko']) {
    const rule = `${prefix === '' ? '' : prefix}/p/${m.old}/  ${prefix}/p/${m.next}/  301`;
    if (!lines.has(rule)) {
      lines.add(rule);
      added++;
    }
  }
}
fs.writeFileSync(REDIR, [...lines].join('\n') + '\n');
console.log(`✓ _redirects 追加 ${added} 条规则（共 ${lines.size} 行）`);

console.log('\n完成。下一步：npm run build 看页数与 sitemap。');
