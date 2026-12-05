/**
 * 分语种 sitemap 生成器。
 *
 * 为什么不用 `sitemap-[lang].xml.ts`：Astro 的动态段要求整个路径段是 `[param]`，
 * 前缀混合（`sitemap-zh.xml`）不被解析成参数。所以拆成四个静态路由文件，
 * 共用这里的 buildSitemap —— 少写三份重复逻辑，路由却是干净的静态路径。
 */
import { LANGS, langAlternates, type Lang } from '../i18n/site';
import { siteUrls } from './urls';

export function buildSitemap(lang: Lang, origin: string): string {
  const prefix = LANGS.find((l) => l.code === lang)?.prefix ?? '';
  const urls = siteUrls(lang).filter((u) => u.indexable);

  const entries = urls
    .map((u) => {
      const loc = u.path ? `${origin}${prefix}/${u.path}/` : `${origin}${prefix || ''}/`;
      const alts = langAlternates(origin, u.path)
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
