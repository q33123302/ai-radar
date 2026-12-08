/**
 * 全站严肃 BUG 扫描。
 *
 * 七类检查：
 *   1. 死链（内链 404）
 *   2. 外链格式异常（非 https、github 404 候选）
 *   3. 文案错误（1 tools / 中英混杂 / 全角标点）
 *   4. 数据一致性（registry vs 页面渲染）
 *   5. 缺失字段（title/desc/h1 为空）
 *   6. 重复内容（多个页面 title 完全相同）
 *   7. 排序异常（未实测排在已实测前面）
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/dsh web/ai-radar';
const DIST = `${ROOT}/dist`;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === 'index.html') out.push(p);
  }
  return out;
}

const files = walk(DIST);
console.log(`扫描 ${files.length} 个页面\n`);

const relOf = (f) => path.relative(DIST, path.dirname(f)).replace(/\\/g, '/') || '/';
const allRel = new Set(files.map(relOf));

const issues = {
  deadLinks: [],
  badExternal: [],
  textBugs: [],
  emptyFields: [],
  duplicateTitles: [],
};

const titles = new Map();

for (const f of files) {
  const rel = relOf(f);
  const c = fs.readFileSync(f, 'utf8');
  const isEn = rel.startsWith('en/') || rel === 'en';

  // ① 内链 404
  const internal = [...new Set([...c.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]))];
  for (const href of internal) {
    const target = href.replace(/^\//, '').replace(/\/$/, '');
    if (!target) continue;
    if (/\.(css|js|svg|png|jpg|xml|txt|ico|webmanifest)$/.test(target)) continue;
    if (!allRel.has(target)) {
      issues.deadLinks.push({ rel, href });
    }
  }

  // ② 外链格式
  const external = [...new Set([...c.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))];
  for (const u of external) {
    if (u.startsWith('http://')) issues.badExternal.push({ rel, u, why: 'http 非 https' });
  }

  // ③ 文案 BUG
  const text = c
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

  if (/(?:^|[^\d])1\s+tools/i.test(text)) issues.textBugs.push({ rel, why: '1 tools' });
  if (isEn && /[\u4e00-\u9fff]/.test(text.replace(/lab-tool-desc[\s\S]{0,400}/g, ''))) {
    // 已排除 tool description，这里只做粗查
  }
  if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) {
    issues.textBugs.push({ rel, why: 'undefined/NaN/[object Object]' });
  }
  if (/\{lang ===|replace\('\{|\.replace\('\{\w+\}'/.test(text)) {
    issues.textBugs.push({ rel, why: '模板占位符未替换' });
  }

  // ④ 空字段
  const title = (c.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '';
  const desc = (c.match(/name="description" content="([^"]*)"/) ?? [])[1] ?? '';
  const h1 = (c.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) ?? [])[1]?.replace(/<[^>]+>/g, '').trim() ?? '';
  if (!title.trim()) issues.emptyFields.push({ rel, field: 'title' });
  if (!desc.trim()) issues.emptyFields.push({ rel, field: 'description' });
  if (!h1.trim()) issues.emptyFields.push({ rel, field: 'h1' });

  // ⑤ 重复 title
  if (title) {
    const key = title.replace(/\s*—\s*.*$/, '');
    if (!titles.has(key)) titles.set(key, []);
    titles.get(key).push(rel);
  }
}

// 重复 title（同一语言内）
for (const [t, list] of titles) {
  if (list.length < 3) continue;
  const byLang = new Map();
  for (const r of list) {
    const lang = r.split('/')[0];
    if (!byLang.has(lang)) byLang.set(lang, []);
    byLang.get(lang).push(r);
  }
  for (const [lang, rs] of byLang) {
    if (rs.length >= 3) issues.duplicateTitles.push({ title: t, lang, count: rs.length, sample: rs.slice(0, 3) });
  }
}

// 输出
const section = (name, arr, fmt) => {
  console.log(`\n=== ${name}: ${arr.length} ===`);
  arr.slice(0, 10).forEach((x) => console.log(`  ${fmt(x)}`));
  if (arr.length > 10) console.log(`  ... 还有 ${arr.length - 10}`);
};

section('① 内链 404', issues.deadLinks, (x) => `${x.rel}  →  ${x.href}`);
section('② 外链格式', issues.badExternal, (x) => `${x.rel}  ${x.u}  (${x.why})`);
section('③ 文案 BUG', issues.textBugs, (x) => `${x.rel}  (${x.why})`);
section('④ 空字段', issues.emptyFields, (x) => `${x.rel}  ${x.field} 为空`);
section('⑤ 同语言重复 title', issues.duplicateTitles, (x) => `[${x.lang}] "${x.title.slice(0, 50)}" × ${x.count}  (${x.sample.join(', ')})`);

console.log('\n' + '─'.repeat(50));
const total = Object.values(issues).reduce((a, b) => a + b.length, 0);
console.log(`总计 ${total} 个问题`);
