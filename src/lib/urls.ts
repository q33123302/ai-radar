/**
 * sitemap 与内链共用的 URL 清单（不含语言前缀）。
 *
 * 只输出「该语言下允许索引」的页面 —— 这与页面自身的 noindex 判定同源，
 * 避免出现 sitemap 提交了 noindex 页的自相矛盾。
 */
import type { Lang } from '../i18n/site';
import { projects, allProjects, byCategory, byClient, byTag, localized, indexable, thinContent, dailyDates, projectsOfDaily, allClients, isProbed, clientProjects, isProjectIndexable, projectLastmod } from './registry';
import { approvedVsPairs } from './vs';
import { loadLab } from './lab';
import { isGscKeep } from './gsc-keep';
import { isWhitelistedIndexPath } from './index-policy';

export interface SiteUrl {
  /** 无语言前缀，如 'p/foo--bar'；首页为 '' */
  path: string;
  lastmod?: string;
  /** 该语言是否索引 */
  indexable: boolean;
}

/**
 * 项目数少于阈值的标签页不生成、不进 sitemap。
 *
 * 演进：3 → 5 → 8。3 时 177 个项目长出 68 个标签页（4 语言 272 个 URL），
 * 大量 esp32 / docx / 3d 这种只有三四条项目的泛词；提到 8 后只剩真正成规模的标签，
 * 腾出的抓取预算给 /vs/ 对比页和 /token/ 工具页这些有明确搜索意图的页面。
 */
const MIN_TAG_PROJECTS = 8;

/** 同义标签归一：agents/ai-agent/agentic-ai 全部并到 agent */
const TAG_ALIASES: Record<string, string> = {
  agents: 'agent',
  'ai-agent': 'agent',
  'ai-agents': 'agent',
  'agentic-ai': 'agent',
  golang: 'go',
  'ai-tools': 'ai',
  'mcp-client': 'mcp',
  'mcp-servers': 'mcp',
  'mcp-server': 'mcp',
};

export function normalizeTag(tag: string): string {
  const t = String(tag ?? '').trim().toLowerCase();
  return TAG_ALIASES[t] ?? t;
}

export function tagPages(): string[] {
  // 先按别名归并，再按归并后的项目数过滤
  const merged = new Map<string, Set<string>>();
  for (const [rawTag, list] of byTag().entries()) {
    const tag = normalizeTag(rawTag);
    const set = merged.get(tag) ?? new Set<string>();
    for (const p of list) set.add(p.slug);
    merged.set(tag, set);
  }
  return [...merged.entries()]
    .filter(([, set]) => set.size >= MIN_TAG_PROJECTS)
    .map(([tag]) => tag)
    .sort();
}

/** 见 siteUrls 内的别名说明：与 public/_redirects 的 301 规则必须保持一致 */
const REDIRECTED_ALIASES = new Set(['modelcontextprotocol--server-github']);

/**
 * 该 slug 是否已 301 到正式页。
 *
 * 页面模板据此也标 noindex：_redirects 有规则条数上限，一旦别名规则被挤出上限，
 * 页面就会以 200 复活成重复页；noindex 是第二道保险。
 */
export function isRedirectedAlias(slug: string): boolean {
  return REDIRECTED_ALIASES.has(slug);
}

export function siteUrls(lang: Lang): SiteUrl[] {
  const urls: SiteUrl[] = [
    { path: '', indexable: true },
    { path: 'all', indexable: true },
    { path: 'builder', indexable: true },
    { path: 'convert', indexable: true },
    { path: 'token', indexable: true },
    { path: 'lab', indexable: true },
    { path: 'about', indexable: true },
    // 内链枢纽：分类 / 客户端 / 对比（2026-12-28）
    { path: 'c', indexable: true },
    { path: 'for', indexable: true },
  ];
  // /vs/ hub：只有存在已批准对比页的语言才有内容（手工页仅 zh/en）
  if (lang === 'zh' || lang === 'en') urls.push({ path: 'vs', indexable: true });

  /**
   * 两个独立工具页（配置互转器 / 安全体检）已升级为四语 Astro 页面。
   */
  urls.push({ path: 'tools/mcp-converter', indexable: true });
  urls.push({ path: 'tools/mcp-audit', indexable: true });

  /**
   * 分类页：**other 不进 sitemap**。
   *
   * `/c/other/`（81 个项目，占全站 23.5%）是全站最大分类，但它是个垃圾桶 ——
   * 没人会搜「other AI tools」或「其他 MCP」。留着索引只会被 Google 认定
   * 为「批量生成的低质聚合页」。页面仍可访问（站内筛选入口），只是不索引。
   */
  // 列表页门槛：至少 3 个「已实测且可索引」的项目才进 sitemap，
  // 否则是空壳/极薄列表页，只会稀释质量分
  const MIN_LIST_PROJECTS = 3;
  /**
   * 分类页门槛看「可索引项目数」，不看「带四语文案的实测数」。
   *
   * 之前要求 isProbed + 非薄，结果手工导入的实测项目（excel / postgres /
   * chrome-devtools 这些还没跑 i18n 的）全被 thinContent 判薄，
   * /c/ 只剩 data 和 browser 两个分类能进 sitemap，另外 30 多个分类页白做。
   */
  const countIn = (list: any[]) => list.filter((x) => x.gate?.tier !== 'C' && indexable(x, lang)).length;

  for (const [cat, list] of byCategory()) {
    if (cat === 'other') continue;
    if (countIn(list) < MIN_LIST_PROJECTS) continue;
    urls.push({ path: `c/${cat}`, indexable: true });
  }
  for (const client of [...new Set(allClients())]) {
    if (countIn(clientProjects(client)) < MIN_LIST_PROJECTS) continue;
    urls.push({ path: `for/${client}`, indexable: true });
  }

  /**
   * 标签页：**全部不进 sitemap**（2026-12 决策）。
   *
   * 39 个标签 × 4 语 = 156 个页，而它们与分类页/客户端页大面积撞车
   * （`/t/agent/` vs `/c/agent/`、`/t/cursor/` vs `/for/cursor/`），
   * 还有单复数重复（agent-skill / agent-skills）与纯噪音（linux/macos/go/rust）。
   * 新站抓取预算有限，156 个内耗页会把真正有价值的项目页挤出去。
   * 标签页保留站内筛选功能，只是不再提交索引（页面自身带 noindex）。
   */

  // 对比页：只有双方在该语言都可索引时才进 sitemap，否则是空壳
  // 对比页：只收白名单（人工核准过的同场景竞品），不做自动两两配对
  for (const vs of approvedVsPairs()) {
    const pairDates = [projectLastmod(vs.a), projectLastmod(vs.b)].filter(Boolean).sort();
    urls.push({ path: `vs/${vs.slug}`, lastmod: pairDates.pop(), indexable: true });
  }

  /**
   * 手工对比页：不走 vsPairs（那是自动配对），必须单独登记。
   *
   * 踩过的坑：写完手工页却没进 sitemap —— 因为上面只遍历 vsPairs()，
   * 手工页不在其中，Google 永远发现不了。新增手工 /vs/ 页时记得在这里补一条。
   * 目前只有中/英两版，所以只在 zh 和 en 下登记。
   */
  if (lang === 'zh' || lang === 'en') {
    urls.push({ path: 'vs/playwright-mcp-vs-chrome-devtools-mcp', indexable: true });
  }

  /**
   * 已 301 到正式 slug 的历史别名：不进 sitemap，也不参与 hreflang 组。
   *
   * modelcontextprotocol/server-github 是 github/github-mcp-server 在 servers
   * monorepo 里的旧路径（实测 26 工具 / 3,548 token 与正式页一致）。
   * 规则写在 public/_redirects，这里同步排除 —— 否则 sitemap 会提交一组 301 URL，
   * 而 301 目标又出现在同一张表里，属于典型的 sitemap 卫生问题。
   */
  // 遍历 allProjects()：tier C 的页面平时不入 sitemap，但 GSC 白名单命中的要放回；
  // 其余 C 档 indexable=false，会被 sitemap/IndexNow 过滤掉。
  for (const p of allProjects()) {
    if (REDIRECTED_ALIASES.has(p.slug)) continue;
    const text = localized(p.slug, lang);
    urls.push({
      path: `p/${p.slug}`,
      lastmod: projectLastmod(p),
      // 只有真机实测 ok:true 的项目页（或 GSC 白名单页）才进 sitemap；其余 noindex
      indexable: isProjectIndexable(p, lang),
    });
  }

  /**
   * 实测详情页 /lab/<slug>/。
   *
   * 之前完全没登记 —— `/lab/` 主页在 sitemap 里，但 24 个详情页一条都没有，
   * 等于这些页只能靠内链被爬到，收录慢且不可控。
   *
   * 全部登记，包括失败项：失败记录本身就是差异内容
   * （「这个包试了两个名字都跑不通」是别人搜得到、目录站不写的）。
   *
   * lastmod 用实际探测日期，不是构建日期。
   */
  // /lab/<slug> 已 301 到 /p/<slug>，不再单独进 sitemap（避免孪生页互抢）
  // 保留 loadLab 导入供 /lab/ 总榜单页使用
  void loadLab;

  /**
   * /daily/<date>/ 不登记。
   *
   * 按日期归档的页面没有自然搜索需求（没人搜「2026-12-05 新增了什么」），
   * 而且每过一天就多一个薄页。它们现在标 noindex + follow，
   * 只作为站内导航存在，不占 sitemap 和抓取配额。
   */

  // 2027-01-02 止血：sitemap 只保留白名单核心页（与 Base 的 noindex 判定同源）。
  // 白名单 = 4 个语种首页 + 中文 /all/ + data/gsc-keep.json 命中的项目页。
  return urls.map((u) => ({ ...u, indexable: u.indexable && isWhitelistedIndexPath(lang, u.path) }));
}

/** 该语言下所有可索引的完整路径（带前缀），供 IndexNow 使用 */
export function indexablePaths(lang: Lang, prefix: string): string[] {
  return siteUrls(lang)
    .filter((u) => u.indexable)
    .map((u) => (u.path ? `${prefix}/${u.path}/` : `${prefix || ''}/`));
}
