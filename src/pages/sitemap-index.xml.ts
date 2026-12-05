import type { APIRoute } from 'astro';
import { LANGS } from '../i18n/site';

/** sitemap 索引：四个分语种 sitemap，方便 GSC 按语言分别看收录。 */
export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';
  const today = new Date().toISOString().slice(0, 10);

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LANGS.map(
  (l) => `  <sitemap>
    <loc>${origin}/sitemap-${l.code}.xml</loc>
    <lastmod>${today}</lastmod>
  </sitemap>`
).join('\n')}
</sitemapindex>`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
