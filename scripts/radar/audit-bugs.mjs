/**
 * 全站 BUG 审计（可作部署前门禁）。
 *
 *   node scripts/radar/audit-bugs.mjs          只报告，不阻断
 *   node scripts/radar/audit-bugs.mjs --strict 硬伤直接 exit 1（CI 用）
 *
 * 硬伤（阻断）：内链 404 / 空 title·desc·h1 / undefined·NaN·[object Object] /
 *              模板占位符未替换 / 英文页非工具说明区的中文残留 / 1 tools
 * 软伤（只报告）：外链格式 / 同语言重复 title
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIST = path.join(ROOT, 'dist');
const STRICT = process.argv.includes('--strict');

// 允许出现中文的英文页区块（tools/list 原样文本，翻译它就是篡改实测数据）
const ALLOW_CJK_IN = [/<td[^>]*class="[^"]*lab-tool-desc[^"]*"[\s\S]*?<\/td>/gi, /<pre[\s\S]*?<\/pre>/gi, /<code[\s\S]*?<\/code>/gi];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === 'index.html') out.push(p);
  }
  return out;
}

if (!fs.existsSync(DIST)) {
  console.error('✗ dist 不存在，先 npm run build');
  process.exit(1);
}

const files = walk(DIST);
const relOf = (f) => path.relative(DIST, path.dirname(f)).replace(/\\/g, '/') || '/';
const allRel = new Set(files.map(relOf));

const fatal = { deadLinks: [], emptyFields: [], textBugs: [], cjkInEn: [] };
const warn = { badExternal: [], dupTitles: [] };
const titles = new Map();

for (const f of files) {
  const rel = relOf(f);
  const raw = fs.readFileSync(f, 'utf8');
  const isEn = rel === 'en' || rel.startsWith('en/');

  // ── 内链 ──
  const internal = [...new Set([...raw.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]))];
  for (const href of internal) {
    const target = href.replace(/^\//, '').replace(/\/$/, '');
    if (!target) continue;
    if (/\.(css|js|svg|png|jpg|jpeg|webp|xml|txt|ico|webmanifest)$/.test(target)) continue;
    if (!allRel.has(target)) fatal.deadLinks.push({ rel, href });
  }

  // ── 外链 ──
  for (const u of [...new Set([...raw.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))]) {
    if (u.startsWith('http://')) warn.badExternal.push({ rel, u });
  }

  // ── 字段 ──
  const title = (raw.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '';
  const desc = (raw.match(/name="description" content="([^"]*)"/) ?? [])[1] ?? '';
  const h1 = (raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) ?? [])[1]?.replace(/<[^>]+>/g, '').trim() ?? '';
  if (!title.trim()) fatal.emptyFields.push({ rel, field: 'title' });
  if (!desc.trim()) fatal.emptyFields.push({ rel, field: 'description' });
  if (!h1.trim()) fatal.emptyFields.push({ rel, field: 'h1' });

  if (title) {
    const key = title.replace(/\s*[—|]\s*.*$/, '');
    if (!titles.has(key)) titles.set(key, []);
    titles.get(key).push(rel);
  }

  // ── 文案（在原文 + JSON-LD 上都查，不只剥标签后的文本）──
  const noScript = raw.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const text = noScript.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  // 1 tools（不区分大小写，原文与文本都查）
  if (/(?:^|[^\d])1\s+tools/i.test(noScript) || /(?:^|[^\d])1\s+tools/i.test(text)) {
    const m = (noScript.match(/.{0,40}(?:^|[^\d><-])1\s+tools.{0,30}/i) ?? [])[0] ?? '';
    fatal.textBugs.push({ rel, why: '1 tools', sample: m.replace(/\s+/g, ' ').trim() });
  }
  // 运行时错误值
  if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) {
    const m = (text.match(/.{0,40}(undefined|NaN|\[object Object\]).{0,30}/) ?? [])[0] ?? '';
    fatal.textBugs.push({ rel, why: 'undefined/NaN/[object Object]', sample: m.trim() });
  }
  // 模板占位符未替换
  if (/\{lang ===|\{tools\}|\{n\}|\{count\}/.test(text)) {
    fatal.textBugs.push({ rel, why: '模板占位符未替换', sample: '' });
  }

  // ── 英文页中文残留（排除工具原文块）──
  if (isEn) {
    let body = noScript
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
    for (const re of ALLOW_CJK_IN) body = body.replace(re, ' ');
    body = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const m = body.match(/.{0,25}[\u4e00-\u9fff].{0,25}/);
    if (m) fatal.cjkInEn.push({ rel, sample: m[0].trim() });
  }
}

// 重复 title（同语言 ≥3 页）
for (const [t, list] of titles) {
  const byLang = new Map();
  for (const r of list) {
    const lang = r.split('/')[0];
    if (!byLang.has(lang)) byLang.set(lang, []);
    byLang.get(lang).push(r);
  }
  for (const [lang, rs] of byLang) {
    if (rs.length >= 3) warn.dupTitles.push({ title: t, lang, count: rs.length });
  }
}

// ── 输出 ──
const show = (name, arr, fmt, limit = 12) => {
  const flag = arr.length ? '✗' : '✓';
  console.log(`\n${flag} ${name}: ${arr.length}`);
  arr.slice(0, limit).forEach((x) => console.log(`    ${fmt(x)}`));
  if (arr.length > limit) console.log(`    ... 还有 ${arr.length - limit}`);
};

console.log(`审计 ${files.length} 个页面${STRICT ? '（--strict 模式）' : ''}`);

console.log('\n──── 硬伤（阻断部署）────');
show('内链 404', fatal.deadLinks, (x) => `${x.rel}  →  ${x.href}`);
show('空字段', fatal.emptyFields, (x) => `${x.rel}  ${x.field}`);
show('文案 BUG', fatal.textBugs, (x) => `${x.rel}  ${x.why}${x.sample ? '  「' + x.sample.slice(0, 60) + '」' : ''}`);
show('英文页中文残留', fatal.cjkInEn, (x) => `${x.rel}  「${x.sample.slice(0, 50)}」`);

console.log('\n──── 软伤（只报告）────');
show('外链 http', warn.badExternal, (x) => `${x.rel}  ${x.u}`);
show('同语言重复 title', warn.dupTitles, (x) => `[${x.lang}] "${x.title.slice(0, 40)}" × ${x.count}`);

const fatalTotal = Object.values(fatal).reduce((a, b) => a + b.length, 0);
const warnTotal = Object.values(warn).reduce((a, b) => a + b.length, 0);

console.log('\n' + '─'.repeat(50));
console.log(`硬伤 ${fatalTotal} 个 · 软伤 ${warnTotal} 个`);

if (STRICT && fatalTotal > 0) {
  console.error('\n✗ --strict：硬伤存在，阻断部署');
  process.exit(1);
}
console.log('✓ 审计通过');
