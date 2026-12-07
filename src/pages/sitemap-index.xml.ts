import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { LANGS } from '../i18n/site';
import { registry } from '../lib/registry';

/**
 * sitemap 索引：四个分语种 sitemap，方便 GSC 按语言分别看收录。
 *
 * ## lastmod 该用哪个时间
 *
 * 不能用**构建时间** —— 每次改一行代码都会让 lastmod 跳到今天，
 * Google 会认为全站内容天天在变，这个信号就废了。
 *
 * 也不能只信 `registry.generated_at` —— 那是爬虫写数据的时间戳，
 * 而站点内容还会因为别的来源变化：手工补的实测数据（data/lab/）、
 * 噪音下架（registry 本身）、标题重写（源码）。
 *
 * 所以取**数据文件的实际 mtime**：registry.json、data/lab/ 下最新的那个。
 * 判断依据是「内容真的变了没有」，而不是「今天有没有构建」。
 */
function contentLastmod(): string {
  const root = process.cwd();
  const candidates = [
    path.join(root, 'data', 'registry.json'),
    path.join(root, 'data', 'lab.json'),
    path.join(root, 'data', 'gated.json'),
  ];

  // data/lab/ 下每个单项目实测文件都算内容变更
  const labDir = path.join(root, 'data', 'lab');
  if (fs.existsSync(labDir)) {
    for (const f of fs.readdirSync(labDir)) {
      if (f.endsWith('.json')) candidates.push(path.join(labDir, f));
    }
  }

  let newest = 0;
  for (const f of candidates) {
    try {
      const m = fs.statSync(f).mtimeMs;
      if (m > newest) newest = m;
    } catch {}
  }

  // 全都读不到时退回 registry 的 generated_at，再不行用今天
  if (!newest) {
    const g = registry().generated_at;
    return (g ? new Date(g) : new Date()).toISOString().slice(0, 10);
  }
  return new Date(newest).toISOString().slice(0, 10);
}

export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';
  const lastmod = contentLastmod();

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
