/**
 * 分语种 sitemap 生成器。
 *
 * 两个关键点：
 *   1. 每个 URL 内嵌四语 `xhtml:link`，让 Google 不必渲染页面就能确认语言版本关系；
 *   2. 只声明**真正可索引**的语言版本 —— 某个语言页被标 noindex 时若仍出现在
 *      alternate 里，会破坏 hreflang 互指（Google 官方明确要求 alternate 目标可索引）。
 *
 * 为什么不用 `sitemap-[lang].xml.ts`：Astro 的动态段要求整个路径段是 `[param]`，
 * 前缀混合不被解析成参数。所以拆成四个静态路由文件，共用这里的 buildSitemap。
 */
import { LANGS, langAlternates, type Lang } from '../i18n/site';
import { siteUrls } from './urls';

/** 建一张「path → 哪些语言可索引」的表，供 hreflang 过滤 */
function buildIndexableMap(): Map<string, Lang[]> {
  const map = new Map<string, Lang[]>();
  for (const l of LANGS) {
    for (const u of siteUrls(l.code)) {
      if (!u.indexable) continue;
      const arr = map.get(u.path) ?? [];
      arr.push(l.code);
      map.set(u.path, arr);
    }
  }
  return map;
}

export function buildSitemap(lang: Lang, origin: string): string {
  const prefix = LANGS.find((l) => l.code === lang)?.prefix ?? '';
  const indexableByPath = buildIndexableMap();
  const urls = siteUrls(lang).filter((u) => u.indexable);

  const entries = urls
    .map((u) => {
      const loc = u.path ? `${origin}${prefix}/${u.path}/` : `${origin}${prefix || ''}/`;
      const langs = indexableByPath.get(u.path) ?? [lang];
      const alts = langAlternates(origin, u.path, langs)
        .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`)
        .join('\n');
      const lastmod = u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : '';
      return `  <url>\n    <loc>${loc}</loc>${lastmod}\n${alts}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries}
</urlset>`;
}

export const XML_HEADERS = { 'Content-Type': 'application/xml; charset=utf-8' } as const;
