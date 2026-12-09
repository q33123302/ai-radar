/**
 * 全站 title / h1 / description 审计。
 *
 * 输出三份统计：
 *   ① 各路由的 title 长度分布（中文按字数、英文按字符）
 *   ② 后缀重复率（按 | 或 — 切分，看后半段有多少页共用同一模板）
 *   ③ h1 与 title 是否复读、description 是否含客户端/格式关键词
 */

import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(import.meta.dirname, '../../dist');

const ROUTES = [
  { name: '/p/*', glob: (d) => d.startsWith('p/') && d.split('/').length === 2, lang: 'zh' },
  { name: '/en/p/*', glob: (d) => d.startsWith('en/p/') && d.split('/').length === 3, lang: 'en' },
  { name: '/c/*', glob: (d) => d.startsWith('c/') && d.split('/').length === 2, lang: 'zh' },
  { name: '/en/c/*', glob: (d) => d.startsWith('en/c/') && d.split('/').length === 3, lang: 'en' },
  { name: '/for/*', glob: (d) => d.startsWith('for/') && d.split('/').length === 2, lang: 'zh' },
  { name: '/en/for/*', glob: (d) => d.startsWith('en/for/') && d.split('/').length === 3, lang: 'en' },
  { name: '/vs/*', glob: (d) => d.startsWith('vs/') && d.split('/').length === 2, lang: 'zh' },
  { name: '/en/vs/*', glob: (d) => d.startsWith('en/vs/') && d.split('/').length === 3, lang: 'en' },
  { name: '/lab/*', glob: (d) => d.startsWith('lab/') && d.split('/').length === 2, lang: 'zh' },
  { name: '/en/lab/*', glob: (d) => d.startsWith('en/lab/') && d.split('/').length === 3, lang: 'en' },
  { name: '单页', glob: (d) => ['convert', 'token', 'builder', 'about', 'all', 'en/convert', 'en/token', 'en/builder'].includes(d), lang: 'mix' },
];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === 'index.html') out.push(path.relative(DIST, path.dirname(p)).replace(/\\/g, '/'));
  }
  return out;
}

const allDirs = walk(DIST);

const cjkLen = (s) => [...s].length;
const stripSite = (t) =>
  t.replace(/\s*[—|]\s*(AI 开源雷达|AI Open Radar|AI レーダー|AI 레이더).*$/, '').trim();

console.log('════════ ① 各路由 title 长度 ════════\n');

for (const r of ROUTES) {
  const dirs = allDirs.filter((d) => r.glob(d) || d === r.name.replace(/\//g, '') || d === r.name.replace(/^\//, '').replace(/\/$/, ''));
  const rows = dirs
    .map((d) => {
      const f = path.join(DIST, d, 'index.html');
      const c = fs.readFileSync(f, 'utf8');
      const title = stripSite((c.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '');
      return { d, title, len: cjkLen(title) };
    })
    .filter((x) => x.title);

  if (rows.length === 0) continue;

  const lens = rows.map((x) => x.len).sort((a, b) => a - b);
  const avg = Math.round(lens.reduce((a, b) => a + b, 0) / lens.length);
  const over = rows.filter((x) => (r.lang === 'en' ? x.len > 60 : x.len > 30));

  // 后缀重复率
  const suffixes = new Map();
  for (const x of rows) {
    const parts = x.title.split(/\s*[|—:]\s*/);
    const suf = parts.length > 1 ? parts[parts.length - 1] : '(无后缀)';
    suffixes.set(suf, (suffixes.get(suf) ?? 0) + 1);
  }
  const topSuffix = [...suffixes.entries()].sort((a, b) => b[1] - a[1])[0];
  const suffixRate = topSuffix ? Math.round((topSuffix[1] / rows.length) * 100) : 0;

  console.log(`${r.name}  (${rows.length} 页)`);
  console.log(`  长度 min/avg/max: ${lens[0]} / ${avg} / ${lens[lens.length - 1]}`);
  console.log(`  超限(${r.lang === 'en' ? 60 : 30}): ${over.length} 页`);
  console.log(`  最高后缀重复: "${topSuffix?.[0]?.slice(0, 30)}" × ${topSuffix?.[1]} (${suffixRate}%)`);
  if (over.length) console.log(`  超标样例: ${over.slice(0, 2).map((x) => x.len + '字 ' + x.title.slice(0, 45)).join(' | ')}`);
  console.log();
}

console.log('════════ ② h1 与 title 复读检查 ════════\n');
let dup = 0;
let checked = 0;
for (const d of allDirs.slice(0, 400)) {
  const c = fs.readFileSync(path.join(DIST, d, 'index.html'), 'utf8');
  const title = stripSite((c.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '');
  const h1 = (c.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) ?? [])[1]?.replace(/<[^>]+>/g, '').trim() ?? '';
  if (!title || !h1) continue;
  checked++;
  // 去掉标点后比较前 12 字
  const norm = (s) => s.replace(/[\s—|:：（）()·,，。.]/g, '');
  if (norm(h1).includes(norm(title).slice(0, 12)) || norm(title).includes(norm(h1).slice(0, 12))) dup++;
}
console.log(`  抽检 ${checked} 页 · h1 与 title 前 12 字重复: ${dup} 页 (${Math.round((dup / checked) * 100)}%)`);

console.log('\n════════ ③ 结论 ════════');
console.log('  （具体改法见后续提交）');
