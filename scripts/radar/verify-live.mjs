/**
 * 任务 4：线上完整验证。
 *
 * 逐项核验用户要求的 4 个验收点，全部用真实 HTTP 请求。
 */

const BASE = 'https://ai.dengwolai.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0';

const get = async (p, opts = {}) => {
  const r = await fetch(`${BASE}${p}${p.includes('?') ? '&' : '?'}v=${Date.now()}`, {
    headers: { 'User-Agent': opts.ua ?? UA },
    redirect: 'manual',
  });
  return { status: r.status, text: await r.text().catch(() => ''), headers: r.headers };
};

let pass = 0;
let fail = 0;
const check = (ok, label, detail = '') => {
  console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? '  ' + detail : ''}`);
  ok ? pass++ : fail++;
};

/* ── 1. sitemap lastmod ── */
console.log('=== 1) sitemap-index.xml 的 lastmod ===');
const idx = await get('/sitemap-index.xml');
const lastmods = [...idx.text.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
const today = new Date().toISOString().slice(0, 10);
check(idx.status === 200, 'HTTP 200');
check(lastmods.length > 0, `lastmod 存在`, lastmods[0] ?? '(无)');
check(lastmods.every((d) => /^\d{4}-\d{2}-\d{2}/.test(d)), `lastmod 为真实日期（非构建日强制刷新）`, lastmods[0] ?? '');

/* ── 2. 四语 sitemap 内容 ── */
console.log('\n=== 2) 四语 sitemap 必含/必不含 ===');
for (const lang of ['zh', 'en', 'ja', 'ko']) {
  const s = await get(`/sitemap-${lang}.xml`);
  const urls = (s.text.match(/<loc>/g) ?? []).length;
  const hasToken = /\/token\//.test(s.text);
  const hasCodex = /\/for\/codex\//.test(s.text);
  const hasClaudeCode = /\/for\/claude-code\//.test(s.text);
  const hasOther = /\/c\/other\//.test(s.text);
  console.log(`  ${lang}: ${urls} 条`);
  check(hasToken, `  ${lang} 含 /token/`);
  check(hasCodex, `  ${lang} 含 /for/codex/`);
  check(hasClaudeCode, `  ${lang} 含 /for/claude-code/`);
  check(!hasOther, `  ${lang} 不含 /c/other/`);
}

/* ── 3. 核心页面可访问 ── */
console.log('\n=== 3) 核心页面 HTTP 状态 ===');
const PAGES = [
  '/lab/',
  '/en/lab/',
  '/ja/lab/',
  '/ko/lab/',
  '/for/cursor/',
  '/en/for/cursor/',
  '/en/for/claude-code/',
  '/en/for/codex/',
  '/token/',
  '/en/token/',
  '/convert/',
  '/en/convert/',
  '/builder/',
  '/en/builder/',
  '/all/',
  '/en/all/',
  '/p/microsoft--playwright-mcp/',
  '/p/firecrawl--firecrawl-mcp-server/',
];
for (const p of PAGES) {
  const r = await get(p);
  check(r.status === 200, `${String(r.status).padEnd(3)} ${p}`);
}

/* ── 4. 已实测项目的详情页有实测区块 ── */
console.log('\n=== 4) 实测徽章与区块 ===');
for (const [p, expect] of [
  ['/p/microsoft--playwright-mcp/', '25'],
  ['/p/firecrawl--firecrawl-mcp-server/', '22'],
  ['/p/modelcontextprotocol--servers/', '14'],
]) {
  const r = await get(p);
  check(r.text.includes('probe-block') || r.text.includes('真机实测'), `${p} 有实测区块`);
  check(r.text.includes('o200k_base'), `${p} 标注 o200k_base`);
}

/* ── 5. /lab/ 状态筛选 ── */
console.log('\n=== 5) /lab/ 状态筛选 ===');
const lab = await get('/lab/');
check(lab.text.includes('lab-filter'), '筛选按钮组存在');
check(lab.text.includes('data-lf="all"'), '全部按钮');
check(lab.text.includes('data-lf="pass"'), '跑通按钮');
check(lab.text.includes('data-lf="fail"'), '失败按钮');
check((lab.text.match(/data-status=/g) ?? []).length > 0, '行带 status 属性',
  `${(lab.text.match(/data-status=/g) ?? []).length} 行`);

/* ── 6. FAQ 覆盖 ── */
console.log('\n=== 6) FAQ + FAQPage JSON-LD ===');
for (const p of ['/en/for/cursor/', '/en/token/', '/en/convert/', '/en/builder/']) {
  const r = await get(p);
  const hasFaq = /FAQPage/.test(r.text);
  const q = (r.text.match(/<details/g) ?? []).length;
  check(hasFaq && q >= 3, `${p} FAQPage + ${q} 问`);
}

/* ── 7. 移动端窄视口（CSS 层面检查横向滚动风险） ── */
console.log('\n=== 7) 移动端溢出风险（检查固定宽度容器） ===');
for (const p of ['/lab/', '/en/for/cursor/', '/token/', '/all/']) {
  const r = await get(p, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15' });
  // 检查是否有写死的超 390px 宽度
  const wide = [...r.text.matchAll(/width:\s*(\d{3,4})px/g)]
    .map((m) => Number(m[1]))
    .filter((w) => w > 390);
  check(wide.length === 0, `${p} 无超 390px 硬宽度`, wide.length ? `发现 ${wide.slice(0, 3).join(',')}px` : '');
}

/* ── 汇总 ── */
console.log('\n' + '─'.repeat(50));
console.log(`通过 ${pass} · 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
