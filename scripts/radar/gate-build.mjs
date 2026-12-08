#!/usr/bin/env node
/**
 * 构建门禁：拿 dist 全量自检，任何一条不过就 exit 1。
 *
 * 三条硬门禁：
 *   1. sitemap 里的每条 URL 必须在 dist 下有对应 HTML（防 404 死链）
 *   2. dist/en/ 下不得有中文字符残留（防英文站漏翻）
 *   3. registry 的 slug 必须全部是 `{owner}--{repo}` 双横杠格式
 *
 *   node scripts/radar/gate-build.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIST = path.join(ROOT, 'dist');

let fails = 0;
const fail = (msg) => {
  console.log(`  ✗ ${msg}`);
  fails++;
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

/* ── 门禁 1：sitemap 死链 ── */
console.log('\n── 门禁 1：sitemap URL 必须都有页面 ──');
let sitemapTotal = 0;
const dead = [];
for (const lang of ['zh', 'en', 'ja', 'ko']) {
  const f = path.join(DIST, `sitemap-${lang}.xml`);
  if (!fs.existsSync(f)) {
    fail(`sitemap-${lang}.xml 不存在`);
    continue;
  }
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    sitemapTotal++;
    const u = new URL(m[1].trim());
    const rel = decodeURIComponent(u.pathname).replace(/^\/|\/$/g, '');
    const html = path.join(DIST, rel, 'index.html');
    const htmlFlat = path.join(DIST, `${rel}.html`);
    if (!fs.existsSync(html) && !fs.existsSync(htmlFlat)) {
      dead.push({ lang, url: m[1].trim(), rel });
    }
  }
}
if (dead.length === 0) {
  pass(`${sitemapTotal} 条 sitemap URL 全部有对应页面`);
} else {
  fail(`${dead.length} 条死链：`);
  dead.slice(0, 15).forEach((d) => console.log(`      ${d.lang}  ${d.rel}`));
}

/* ── 门禁 2：英文站中文残留 ── */
console.log('\n── 门禁 2：dist/en/ 不得有中文 ──');
const CJK = /[\u4e00-\u9fff]/;
const FULLWIDTH = /（|）|；|，|：|「|」/;
const badEn = [];
let enFiles = 0;

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) {
      enFiles++;
      let c = fs.readFileSync(p, 'utf8');

      /**
       * 必须先剔除脚本、注释和代码块，否则全是误报：
       *   - <script> 里是 Astro 内联的 JS，中文是注释
       *   - <pre>/<code> 里是 README 原始安装命令，含中文注释和占位符
       *     （如 `/Users/<你的用户名>/...`）—— 那是引用原文，不该翻译
       */
      c = c
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<svg[\s\S]*?<\/svg>/gi, '')
        .replace(/<pre[\s\S]*?<\/pre>/gi, '')
        .replace(/<code[\s\S]*?<\/code>/gi, '');

      // 只看 title / description / 可见正文
      const title = c.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
      const desc = c.match(/name="description" content="([^"]*)"/)?.[1] ?? '';

      /**
       * 可见正文 = 剥掉标签后的文本，但先排除三类「合法中文」：
       *   1. <header>/<nav> —— 语言切换器里的「中文 / 日本語 / 한국어」是正常功能
       *   2. <pre>/<code> —— README 原始安装命令，含中文注释与占位符
       *   3. <script>/<style>/<svg> —— 非可见内容
       * 属性值（data-clipboard、aria-label）剥标签时自然排除。
       */
      const body = c
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<svg[\s\S]*?<\/svg>/gi, '')
        .replace(/<pre[\s\S]*?<\/pre>/gi, '')
        .replace(/<code[\s\S]*?<\/code>/gi, '')
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        /**
         * /lab/<slug>/ 的工具描述是 tools/list 原样返回的文本，不翻译。
         * 中文项目的 description 本来就是中文（如 zhouxiaoka/autoclip），
         * 强行「翻译」等于篡改实测数据 —— 这里排除，不是放过漏翻。
         */
        .replace(/<td[^>]*class="[^"]*lab-tool-desc[^"]*"[\s\S]*?<\/td>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const hit = [title, desc, body].find((x) => CJK.test(x));
      if (hit) {
        const sample = hit.match(new RegExp(`.{0,30}${CJK.source}.{0,30}`))?.[0] ?? '';
        badEn.push({ file: path.relative(DIST, p), sample: sample.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() });
      } else if (FULLWIDTH.test(title + desc)) {
        const m = (title + desc).match(new RegExp(`.{0,20}${FULLWIDTH.source}.{0,20}`));
        badEn.push({ file: path.relative(DIST, p), sample: '全角标点：' + (m?.[0] ?? '').replace(/\s+/g, ' ') });
      }
    }
  }
}
walk(path.join(DIST, 'en'));

if (badEn.length === 0) {
  pass(`${enFiles} 个英文页，0 中文残留`);
} else {
  fail(`${badEn.length} / ${enFiles} 个英文页有中文或全角标点：`);
  badEn.slice(0, 12).forEach((b) => console.log(`      ${b.file}\n        ${b.sample}`));
}

/* ── 门禁 3：slug 格式 ── */
console.log('\n── 门禁 3：registry slug 必须是双横杠 ──');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'registry.json'), 'utf8'));
const singles = reg.projects.filter((p) => !p.slug.includes('--'));
if (singles.length === 0) {
  pass(`${reg.projects.length} 个 slug 全部符合 {owner}--{repo}`);
} else {
  fail(`${singles.length} 个单横杠 slug：`);
  singles.slice(0, 10).forEach((p) => console.log(`      ${p.slug}  (${p.repo.full_name})`));
}

/* ── 汇总 ── */
console.log('\n' + '─'.repeat(48));
if (fails === 0) {
  console.log(`✓ 门禁全部通过（sitemap ${sitemapTotal} 条 / 英文页 ${enFiles} 个）`);
  process.exit(0);
} else {
  console.log(`✗ ${fails} 项门禁未通过`);
  process.exit(1);
}
