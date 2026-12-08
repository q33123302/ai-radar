/**
 * 动态 SVG 徽章：/badge/<slug>.svg
 *
 * 用途：让已实测的 MCP 作者把徽章嵌进自己的 README，用产品能力换自然外链。
 * 轻量项目（puppeteer 540 tok、slack 681 tok）尤其乐意挂上去炫耀省 Token。
 *
 * 设计对齐 shields.io 扁平风，按 token 消耗自动着色：
 *   < 3k   绿  #4c1   —— 装它几乎不花钱
 *   3k–10k 蓝  #007ec6 —— 常规量级
 *   10k–20k 橙  #fe7d37 —— 偏重，能感受到
 *   > 20k  红  #e05d44 —— 一个就能吃掉大半窗口
 *
 * 纯静态构建输出，Cloudflare Pages 秒开、零运维。
 * 不进 sitemap（图片 URL 不该占网页索引）。
 */

import type { APIRoute } from 'astro';
import { loadLab } from '../../lib/lab';

export function getStaticPaths() {
  const lab = loadLab();
  return [...lab.entries()]
    .filter(([, s]) => s?.ok && s?.exact_tokens)
    .map(([slug]) => ({ params: { slug } }));
}

/** 字符宽度估算（11px Verdana 近似），用于算胶囊宽度 */
const charW = (s: string) => {
  let w = 0;
  for (const ch of s) {
    if (/[\u3000-\u9fff\uff00-\uffef]/.test(ch)) w += 11;
    else if (/[A-Z]/.test(ch)) w += 7.2;
    else if (/[a-z0-9]/.test(ch)) w += 6.2;
    else if (ch === ' ') w += 3.2;
    else w += 6;
  }
  return w;
};

const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

const colorFor = (tok: number) =>
  tok < 3000 ? '#4c1' : tok < 10000 ? '#007ec6' : tok < 20000 ? '#fe7d37' : '#e05d44';

export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug!;
  const s = loadLab().get(slug);

  if (!s?.ok || !s.exact_tokens) {
    // 未实测：返回灰色「not probed」，不假装有数据
    return svgResponse('MCP context', 'not probed', '#9f9f9f');
  }

  const left = 'MCP context';
  const right = `${fmt(s.exact_tokens)} tok · ${s.real_tool_count ?? '?'} ${s.real_tool_count === 1 ? 'tool' : 'tools'}`;
  return svgResponse(left, right, colorFor(s.exact_tokens));
};

function svgResponse(left: string, right: string, color: string) {
  const PAD = 10;
  const lw = Math.round(charW(left) + PAD * 2);
  const rw = Math.round(charW(right) + PAD * 2);
  const total = lw + rw;
  const label = `MCP context: ${right}`;

  // 文字基线在 14（20px 高胶囊垂直居中）
  const lx = lw / 2;
  const rx = lw + rw / 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${esc(label)}">
  <title>${esc(label)}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="${total}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${lw}" height="20" fill="#555"/>
    <rect x="${lw}" width="${rw}" height="20" fill="${color}"/>
    <rect width="${total}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${lx}" y="15" fill="#010101" fill-opacity=".3">${esc(left)}</text>
    <text x="${lx}" y="14">${esc(left)}</text>
    <text x="${rx}" y="15" fill="#010101" fill-opacity=".3">${esc(right)}</text>
    <text x="${rx}" y="14">${esc(right)}</text>
  </g>
</svg>`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      // 徽章内容随复测变化，但不该被浏览器长期缓存 —— 1 小时够
      'Cache-Control': 'public, max-age=3600',
      // 图片不索引
      'X-Robots-Tag': 'noindex',
    },
  });
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
