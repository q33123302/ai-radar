/**
 * 索引白名单（2027-01-02 止血：重度收缩可索引面）。
 *
 * 背景：2026-12-12~15 起 GSC 展示归零，已抓取-尚未编入索引 804 页、404 390 页。
 * 处置：除「GSC 有真实展示/点击」的白名单页面外，其余项目页与多语言聚合页
 * 一律 noindex,follow（页面仍 200 可访问），sitemap 只保留白名单核心页。
 *
 * 白名单（仅此四类）：
 *   1. 四个语种首页（站点根入口）；
 *   2. /all/ 仅中文版（GSC 14 展示；en/ja/ko 版不再索引）；
 *   3. data/gsc-keep.json 里的项目页（含 2027-01-02 补入的两个现存 Top 页）；
 *   4. 无其他。
 *
 * 页面 noindex（Base.astro）与 sitemap（urls.ts）共用本函数，保证同源。
 */
import { isGscKeep } from './gsc-keep';

/** 聚合页白名单：目前只有中文 /all/（有 GSC 展示） */
const WHITELIST_AGGREGATES: Record<string, string[]> = {
  all: ['zh'],
};

/** 去掉首尾斜杠，统一成 'p/slug' / 'all' / '' 形态 */
function norm(path: string): string {
  return String(path ?? '').replace(/^\/+|\/+$/g, '');
}

/** 该语种 + 该路径是否允许 index（true 才输出 index,follow 并进 sitemap） */
export function isWhitelistedIndexPath(lang: string, path: string): boolean {
  const p = norm(path);
  // 1) 四个语种首页
  if (p === '') return true;
  // 2) 聚合页白名单（/all/ 仅 zh）
  const ag = WHITELIST_AGGREGATES[p];
  if (ag) return ag.includes(lang);
  // 3) 项目页：只认 gsc-keep.json
  if (p.startsWith('p/')) return isGscKeep(p.slice(2), lang);
  // 4) 其余一律不索引
  return false;
}
