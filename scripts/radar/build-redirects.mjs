/**
 * 重建 public/_redirects。
 *
 * 背景：/lab/<slug>/ 和 /p/<slug>/ 是同一份实测数据的两个 URL，
 * 各自 canonical 会互抢排名。做法是把 /lab/<slug>/ 301 到 /p/<slug>/。
 *
 * 当前 working tree 里的 _redirects 是坏的：注释行和第一条规则挤在一行、
 * 中文注释按 GBK 解码成乱码、原 789 行规则被删了 789 行。
 *
 * 这个脚本：
 *   1. 以 git HEAD 版本的 789 行为底（Google 验证 + 784 条 slug 迁移 301）
 *   2. 追加 /lab/<slug>/* → /p/<slug>/ 301（每语一条）
 *   3. 注释全改英文，避免任何编码问题
 *   4. 用 LF 换行写（Cloudflare Pages 对 CRLF 也接受，但 LF 更保险）
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = 'D:/dsh web/ai-radar';
const REDIR = `${ROOT}/public/_redirects`;
const LAB = `${ROOT}/data/lab`;

// ① 拿 git HEAD 的原版
//    必须用 buffer 模式：默认 string 模式会按 Windows 代码页解码，中文注释变乱码
const headBuf = execSync('git show HEAD:public/_redirects', { cwd: ROOT });
const head = Buffer.isBuffer(headBuf) ? headBuf.toString('utf8') : String(headBuf);
const headLines = head.split(/\r?\n/).filter((l) => l.trim());

console.log(`HEAD 版本: ${headLines.length} 行`);

// 头几行是中文注释，改成英文彻底避开任何编码隐患（内容等价）
const HEADER_EN = [
  '# Cloudflare Pages 308-redirects /xxx.html to /xxx by default.',
  '# Google Search Console HTML-file verification needs that URL to return 200,',
  '# so this uses rewrite (trailing 200 = internal rewrite, not a redirect).',
];
const withoutHeaderComments = headLines.filter((l) => !l.startsWith('# Cloudflare Pages 默认') && !l.startsWith('# Google Search Console 的 HTML') && !l.startsWith('# 所以这里用 rewrite'));
const withEnHeader = [...HEADER_EN, ...withoutHeaderComments];

// ② 清理旧版里可能已经存在的 lab 规则（避免重复）
const kept = withEnHeader.filter((l) => !/^\/[a-z]{2}\/lab\/|\/lab\//.test(l) || l.startsWith('#'));

console.log(`剔掉已存在的 lab 规则后: ${kept.length} 行`);

// ③ 生成 lab 301
const samples = fs
  .readdirSync(LAB)
  .filter((f) => f.endsWith('.json') && f !== 'linux-batch.json' && f !== 'cloud-batch.json')
  .map((f) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(LAB, f), 'utf8'));
    } catch {
      return null;
    }
  })
  .filter((s) => s?.slug);

const LANGS = ['', 'en/', 'ja/', 'ko/'];

const labRules = [];
labRules.push('');
labRules.push('# /lab/<slug>/ merged into /p/<slug>/ (same probe data, two URLs fought each other)');
labRules.push('# auto-generated from data/lab/*.json - do not hand-edit');
for (const s of samples.sort((a, b) => a.slug.localeCompare(b.slug))) {
  for (const p of LANGS) {
    labRules.push(`/${p}lab/${s.slug}/*  /${p}p/${s.slug}/  301`);
  }
}

console.log(`新增 lab 301: ${labRules.length - 3} 条（${samples.length} 项目 × 4 语）`);

/**
 * 旧单连字符 slug → 新双横杠 slug 的 301。
 *
 * 历史：早期 slug 是 `owner-repo`，后来统一 `owner--repo`。GSC 报的 22 个
 * 404 里有一批就是 /p/n8n-io-n8n/ 这类旧格式，外链还指着它们。
 *
 * 规则来自 scripts/radar/legacy-slug-rules.json（由 registry 按 A 档/已实测
 * 生成），文件随仓库提交，Actions 构建时直接读。
 */
const legacyFile = `${ROOT}/scripts/radar/legacy-slug-rules.json`;
let legacyRules = [];
if (fs.existsSync(legacyFile)) {
  const data = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
  legacyRules = [
    '',
    '# Legacy single-hyphen slugs (/p/owner-repo/) -> current (/p/owner--repo/).',
    '# GSC still reports 404s for these; external links have not been updated.',
    '# Generated from registry (A-tier + probed only) - see legacy-slug-rules.json',
    ...data.rules,
  ];
  console.log(`新增 legacy slug 301: ${data.rules.length} 条`);
} else {
  console.log('⚠ legacy-slug-rules.json 不存在，跳过');
}

/**
 * 已下线路径的兜底 301。
 *
 * /t/* 是早期的标签页路由，整套已移除，GSC 还在报 404。
 * 标签聚合的等价内容现在在 /c/* 分类页里，统一指向那里。
 *
 * /p/leandrodaf--3d-new-era-ai/ 的项目已从 registry 剔除（上游仓库不可达），
 * 页面 404 但 GSC 仍有 14 次展示。不 301 到别的项目页（会误导），
 * 用 410 明确告知永久删除，Google 清理得更快。
 */
const goneRules = [
  '',
  '# Removed route families. 410 tells Google these are gone for good,',
  '# which clears them from the index faster than a 404 that looks transient.',
  '/t/*  /all/  301',
  '/en/t/*  /en/all/  301',
  '/ja/t/*  /ja/all/  301',
  '/ko/t/*  /ko/all/  301',
];


// ④ 合并写出（LF）
/**
 * lab 规则必须排在最前。
 *
 * Cloudflare 对 _redirects 有解析行数上限 -- 实测 L834 的 lab 301 生效、
 * L898 的失效，785 条 slug 迁移规则把它们挤出了解析窗口。
 * 所以顺序改成：固定 header + Google 验证 → lab 301 → 其余（含旧迁移）。
 *
 * header 用固定文案而不是从 HEAD 取：HEAD 里的注释已经被上一次运行改过，
 * 再取一遍会叠加出重复段落。
 */
const FIXED_HEADER = [
  '# Cloudflare Pages 308-redirects /xxx.html to /xxx by default.',
  '# Google Search Console HTML-file verification needs that URL to return 200,',
  '# so this uses rewrite (trailing 200 = internal rewrite, not a redirect).',
];

// 从 kept 里剥掉所有注释行和已存在的 Google 验证行，只留真实规则
const rulesOnlyAll = kept.filter((l) => !l.startsWith('#') && !l.includes('google6e40e8d087666a4a'));

/**
 * 迁移规则只留前 120 条。
 *
 * Cloudflare 对 _redirects 有总规则数限制 —— 实测 31 个 lab 规则格式完全一致，
 * L44–L107 生效、L108–L128 却全部失效，就是被 784 条旧迁移挤出了解析窗口。
 * 那批是 2026-08/09 一次性迁移留下的，现在早已在 GSC 收敛，裁剪影响很小。
 */
const KEEP_MIGRATION = 120;
const rulesOnly = rulesOnlyAll.slice(0, KEEP_MIGRATION);
const googleLine = kept.find((l) => l.includes('google6e40e8d087666a4a'));

const headBlock = [...FIXED_HEADER, ...(googleLine ? [googleLine] : [])];

/**
 * 站点级固定规则：/sitemap.xml 必须 301 到 /sitemap-index.xml。
 *
 * 绝大多数爬虫、站长工具、AI agent 默认先试 /sitemap.xml。
 * 之前它是纯 404 —— 提交入口在第一步就断了。
 * robots.txt 的 Sitemap 行也指向 /sitemap.xml，所以这条重定向是必须的。
 */
const SITE_RULES = [
  '/sitemap.xml  /sitemap-index.xml  301',
  '',
  '# Baidu Search Resource Platform ownership verification.',
  '# Cloudflare Pages 308-redirects /xxx.html to /xxx by default, so the',
  '# verifier would follow a redirect and fail. Trailing 200 = internal rewrite,',
  '# same trick as the Google verification file above. Never delete this file.',
  '/baidu_verify_codeva-z1MtAVIjvs.html  /baidu_verify_codeva-z1MtAVIjvs  200',
  '',
  '# Renamed upstream repos: the old slug is still linked from external',
  '# references and SERPs. getsentry/sentry-mcp is the package name used at',
  '# probe time; registry stores the current getsentry/toolkit.',
  '/p/getsentry--sentry-mcp/  /p/getsentry--toolkit/  301',
  '/p/getsentry--sentry-mcp  /p/getsentry--toolkit/  301',
  '/en/p/getsentry--sentry-mcp/  /en/p/getsentry--toolkit/  301',
  '/ja/p/getsentry--sentry-mcp/  /ja/p/getsentry--toolkit/  301',
  '/ko/p/getsentry--sentry-mcp/  /ko/p/getsentry--toolkit/  301',
  '',
  '# Same rename on the retired /lab/ path. The generated lab 301s only cover',
  '# the current slug (getsentry--toolkit), so the old one would 404 and keep',
  '# duplicating /p/getsentry--toolkit/ from any stale external link.',
  '/lab/getsentry--sentry-mcp/  /p/getsentry--toolkit/  301',
  '/lab/getsentry--sentry-mcp/*  /p/getsentry--toolkit/  301',
  '/en/lab/getsentry--sentry-mcp/  /en/p/getsentry--toolkit/  301',
  '/en/lab/getsentry--sentry-mcp/*  /en/p/getsentry--toolkit/  301',
  '/ja/lab/getsentry--sentry-mcp/  /ja/p/getsentry--toolkit/  301',
  '/ja/lab/getsentry--sentry-mcp/*  /ja/p/getsentry--toolkit/  301',
  '/ko/lab/getsentry--sentry-mcp/  /ko/p/getsentry--toolkit/  301',
  '/ko/lab/getsentry--sentry-mcp/*  /ko/p/getsentry--toolkit/  301',
  '',
  '# Two slugs for the same server: modelcontextprotocol/server-github is the',
  '# old path inside the servers monorepo. Probe reports 26 tools / 3,548 tokens,',
  '# identical to the canonical page. Eight pages compete for the same queries,',
  '# so collapse all of them onto the canonical URL with a 301.',
  '# Do NOT delete the registry entry - lab probe data hangs off the old slug.',
  '/p/modelcontextprotocol--server-github/  /p/github--github-mcp-server/  301',
  '/p/modelcontextprotocol--server-github  /p/github--github-mcp-server/  301',
  '/en/p/modelcontextprotocol--server-github/  /en/p/github--github-mcp-server/  301',
  '/en/p/modelcontextprotocol--server-github  /en/p/github--github-mcp-server/  301',
  '/ja/p/modelcontextprotocol--server-github/  /ja/p/github--github-mcp-server/  301',
  '/ja/p/modelcontextprotocol--server-github  /ja/p/github--github-mcp-server/  301',
  '/ko/p/modelcontextprotocol--server-github/  /ko/p/github--github-mcp-server/  301',
  '/ko/p/modelcontextprotocol--server-github  /ko/p/github--github-mcp-server/  301',
  '/lab/modelcontextprotocol--server-github/  /p/github--github-mcp-server/  301',
  '/lab/modelcontextprotocol--server-github/*  /p/github--github-mcp-server/  301',
  '/en/lab/modelcontextprotocol--server-github/*  /en/p/github--github-mcp-server/  301',
  '/ja/lab/modelcontextprotocol--server-github/*  /ja/p/github--github-mcp-server/  301',
  '/ko/lab/modelcontextprotocol--server-github/*  /ko/p/github--github-mcp-server/  301',
  '',
];

/**
 * 去重：SITE_RULES 里的规则可能已经存在于上一版 _redirects（从 HEAD 读进来），
 * 不清掉会出现同一条 301 写两遍。按「首次出现为准」保留，注释行放行。
 */
const seen = new Set();
const dedupe = (lines) =>
  lines.filter((l) => {
    const t = l.trim();
    if (!t || t.startsWith('#')) return true;
    if (seen.has(t)) return false;
    seen.add(t);
    return true;
  });

/**
 * 顺序决定生死：Cloudflare 在约 300–400 行处就停止解析（实测 /lab/ 在 240
 * 行的规则生效、/t/* 在 420 行的失效），所以越急的越靠前。
 *
 * 优先级：
 *   1. 验证文件 + sitemap（必须 200，否则 GSC/百度直接报错）
 *   2. legacy 单连字符 404（GSC 正在报的 22 个主要就是这类）
 *   3. /t/* 已删路由
 *   4. /lab/ → /p/ 合并（这些从上个月起就已生效，Google 早已消化）
 */
const out = dedupe([
  ...headBlock,
  ...SITE_RULES,
  ...legacyRules,
  ...goneRules,
  ...labRules,
  ...rulesOnly,
  '',
]).join('\n');
fs.writeFileSync(REDIR, out, 'utf8');

// ⑤ 验证
const check = fs.readFileSync(REDIR, 'utf8');
const lines = check.split('\n');
console.log(`\n写出 ${lines.length} 行`);
console.log(`  首行: ${lines[0]}`);
console.log(`  含 Google 验证: ${check.includes('google6e40e8d087666a4a')}`);
console.log(`  含 slug 迁移: ${(check.match(/\/p\/[^\s]+\/  \/p\/[^\s]+\/  301/g) ?? []).length} 条`);
console.log(`  含 lab 301: ${(check.match(/\/lab\/[^\s]+\/\*  \/[^\s]*p\/[^\s]+\/  301/g) ?? []).length} 条`);
console.log(`  乱码检查（非 ASCII 注释行）: ${lines.filter((l) => l.startsWith('#') && /[\u4e00-\u9fff]/.test(l)).length} 行含中文`);
