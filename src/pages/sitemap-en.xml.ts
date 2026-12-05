import type { APIRoute } from 'astro';
import { buildSitemap, XML_HEADERS } from '../lib/sitemap';

export const GET: APIRoute = async ({ site }) =>
  new Response(buildSitemap('en', site?.origin ?? 'https://ai.dengwolai.com'), { headers: XML_HEADERS });
