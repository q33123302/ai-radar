/**
 * sitemap 与内链共用的 URL 清单（不含语言前缀）。
 *
 * 只输出「该语言下允许索引」的页面 —— 这与页面自身的 noindex 判定同源，
 * 避免出现 sitemap 提交了 noindex 页的自相矛盾。
 */
import type { Lang } from '../i18n/site';
import { projects, byCategory, byClient, byTag, localized, indexable, thinContent, dailyDates, projectsOfDaily } from './registry';
import { vsPairs } from './vs';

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

export function siteUrls(lang: Lang): SiteUrl[] {
  const urls: SiteUrl[] = [
    { path: '', indexable: true },
    { path: 'all', indexable: true },
    { path: 'builder', indexable: true },
    { path: 'convert', indexable: true },
    { path: 'token', indexable: true },
    { path: 'lab', indexable: true },
    { path: 'about', indexable: true },
  ];

  for (const cat of byCategory().keys()) urls.push({ path: `c/${cat}`, indexable: true });
  for (const client of byClient().keys()) urls.push({ path: `for/${client}`, indexable: true });
  for (const tag of tagPages()) urls.push({ path: `t/${tag}`, indexable: true });

  // 对比页：只有双方在该语言都可索引时才进 sitemap，否则是空壳
  for (const vs of vsPairs()) {
    const ok =
      indexable(vs.a, lang) &&
      indexable(vs.b, lang) &&
      !thinContent(localized(vs.a.slug, lang)) &&
      !thinContent(localized(vs.b.slug, lang));
    urls.push({ path: `vs/${vs.slug}`, lastmod: vs.a.last_seen, indexable: ok });
  }

  for (const p of projects()) {
    const text = localized(p.slug, lang);
    urls.push({
      path: `p/${p.slug}`,
      lastmod: p.last_seen,
      indexable: indexable(p, lang) && !thinContent(text),
    });
  }

  for (const date of dailyDates()) {
    if (projectsOfDaily(date).length >= 3) urls.push({ path: `daily/${date}`, lastmod: date, indexable: true });
  }

  return urls;
}

/** 该语言下所有可索引的完整路径（带前缀），供 IndexNow 使用 */
export function indexablePaths(lang: Lang, prefix: string): string[] {
  return siteUrls(lang)
    .filter((u) => u.indexable)
    .map((u) => (u.path ? `${prefix}/${u.path}/` : `${prefix || ''}/`));
}
