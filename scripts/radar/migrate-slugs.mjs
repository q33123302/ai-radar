#!/usr/bin/env node
/**
 * 一次性 slug 迁移：把历史数据里混用的单横杠 slug 统一成 `owner--repo`。
 *
 * 影响面：registry.json 的 slug、data/i18n/*.json 文件名、daily/*.json 的 added、
 * 以及所有对外 URL。旧 URL 用 _redirects 做 301，避免已有索引变 404。
 *
 *   node scripts/radar/migrate-slugs.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';
import { slugify } from './lib.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'data');
const I18N = path.join(DATA, 'i18n');
const DAILY = path.join(DATA, 'daily');
const REGISTRY = path.join(DATA, 'registry.json');
const REDIRECTS = path.join(ROOT, 'public', '_redirects');

const DRY = process.argv.includes('--dry');
const LANGS = ['zh', 'en', 'ja', 'ko'];

const registry = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
const moves = [];

for (const p of registry.projects) {
  const next = slugify(p.repo.full_name);
  if (next !== p.slug) moves.push({ p, from: p.slug, to: next });
}

console.log(`需要迁移 ${moves.length} / ${registry.projects.length} 个项目`);

if (!moves.length) {
  console.log('已经是统一格式，无需迁移');
  process.exit(0);
}

moves.slice(0, 10).forEach((m) => console.log(`  ${m.from}  →  ${m.to}`));
if (moves.length > 10) console.log(`  ...还有 ${moves.length - 10} 条`);

if (DRY) process.exit(0);

/* 1) 重命名 i18n 分片 */
let renamed = 0;
for (const m of moves) {
  for (const lang of LANGS) {
    const from = path.join(I18N, `${m.from}.${lang}.json`);
    const to = path.join(I18N, `${m.to}.${lang}.json`);
    if (!fs.existsSync(from)) continue;
    if (fs.existsSync(to)) {
      console.warn(`  ! 目标已存在，跳过：${m.to}.${lang}.json`);
      continue;
    }
    fs.renameSync(from, to);
    // 文件内的 slug 字段也要同步
    const j = JSON.parse(fs.readFileSync(to, 'utf8'));
    j.slug = m.to;
    fs.writeFileSync(to, JSON.stringify(j, null, 2));
    renamed++;
  }
}
console.log(`✓ 重命名 i18n 分片 ${renamed} 个`);

/* 2) 更新 registry */
const map = new Map(moves.map((m) => [m.from, m.to]));
for (const p of registry.projects) {
  if (map.has(p.slug)) p.slug = map.get(p.slug);
}
fs.writeFileSync(REGISTRY, JSON.stringify(registry, null, 2));
console.log('✓ registry.json 已更新');

/* 3) 更新 daily/*.json 的 added 与 highlights */
let dailyFiles = 0;
if (fs.existsSync(DAILY)) {
  for (const f of fs.readdirSync(DAILY).filter((x) => x.endsWith('.json'))) {
    const file = path.join(DAILY, f);
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    let changed = false;
    if (Array.isArray(d.added)) {
      d.added = d.added.map((s) => {
        if (map.has(s)) {
          changed = true;
          return map.get(s);
        }
        return s;
      });
    }
    if (Array.isArray(d.highlights)) {
      d.highlights = d.highlights.map((h) => {
        if (h?.slug && map.has(h.slug)) {
          changed = true;
          return { ...h, slug: map.get(h.slug) };
        }
        return h;
      });
    }
    if (changed) {
      fs.writeFileSync(file, JSON.stringify(d, null, 2));
      dailyFiles++;
    }
  }
}
console.log(`✓ daily 文件更新 ${dailyFiles} 个`);

/* 4) 生成 301 重定向（保留文件里已有的规则） */
const existing = fs.existsSync(REDIRECTS) ? fs.readFileSync(REDIRECTS, 'utf8') : '';
const marker = '# --- slug migration 301 (auto-generated) ---';
const head = existing.split(marker)[0].trimEnd();

const rules = moves
  .map((m) => {
    const lines = [];
    for (const lang of LANGS) {
      const prefix = lang === 'zh' ? '' : `/${lang}`;
      lines.push(`${prefix}/p/${m.from}/  ${prefix}/p/${m.to}/  301`);
      lines.push(`${prefix}/p/${m.from}  ${prefix}/p/${m.to}/  301`);
    }
    return lines.join('\n');
  })
  .join('\n');

fs.writeFileSync(REDIRECTS, `${head}\n\n${marker}\n${rules}\n`);
console.log(`✓ _redirects 追加 ${moves.length * 8} 条 301`);
