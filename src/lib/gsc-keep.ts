/**
 * GSC 白名单：已被 Google Search Console 证明「有真实展示/点击」的页面，
 * 不被默认 noindex 规则一刀切压掉。
 *
 * 背景（2026-12-18）：
 *   - `indexable()` 对 tier B 的 ja/ko 页默认 noindex；tier C 一律 noindex；
 *   - 项目页还叠加了 `!isProbed` 的 noindex；
 *   - 但 GSC 偶尔会给这些默认被挡的页真实展示（如 /ja/p/asobeast--asobeast/），
 *     有一点点展现就说明 Google 认为它有用 —— 对这类页应放行索引并放回 sitemap。
 *
 * 规则：GSC 出过展示/点击 → 写进 data/gsc-keep.json（带证据）→ indexable() 直接
 * 返回 true，并且项目页 noindex 判定把白名单作为豁免，sitemap 也会收录该语种 URL。
 *
 * 数据不可用时（文件缺失/损坏）返回空名单，构建照常进行。
 */
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.join(process.cwd(), 'data', 'gsc-keep.json');

interface GscKeepEntry {
  slug?: string;
  lang?: string;
  path?: string;
  evidence?: string;
}

let cache: Set<string> | null = null;

function load(): Set<string> {
  if (cache) return cache;
  cache = new Set();
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8')) as { project?: GscKeepEntry[] };
    for (const e of j.project ?? []) {
      if (e?.slug && e?.lang) cache.add(`${e.lang}:${e.slug}`);
    }
  } catch {
    /* 没有文件 / JSON 损坏：空名单，不阻断构建 */
  }
  return cache;
}

/** 该语种的项目页是否在 GSC 白名单里（命中则覆盖默认 noindex 规则） */
export function isGscKeep(slug: string, lang: string): boolean {
  return load().has(`${lang}:${slug}`);
}
