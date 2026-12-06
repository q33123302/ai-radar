import type { APIRoute } from 'astro';
import { LANGS } from '../i18n/site';
import { registry } from '../lib/registry';

/**
 * sitemap 索引：四个分语种 sitemap，方便 GSC 按语言分别看收录。
 *
 * `lastmod` 用**数据实际更新时间**（registry.generated_at），不是构建时间。
 * 用构建日期的话，每次改一行代码都会让四个子 sitemap 的 lastmod 跳到今天，
 * Google 会认为全站内容天天变，等于把 lastmod 这个信号废掉。
 */
export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';
  const generated = registry().generated_at;
  const lastmod = (generated ? new Date(generated) : new Date()).toISOString().slice(0, 10);

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LANGS.map(
  (l) => `  <sitemap>
    <loc>${origin}/sitemap-${l.code}.xml</loc>
    <lastmod>${lastmod}</lastmod>
  </sitemap>`
).join('\n')}
</sitemapindex>`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
