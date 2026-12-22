/**
 * 全站中间件（Cloudflare Pages Functions）。
 *
 * 唯一职责：旧 /skills/{slug} 与 /{lang}/skills/{slug}（en/ja/ko，可带尾斜杠）的精准 301。
 *   - 查 functions/_skills-map.json（由 scripts/radar/build-skills-map.mjs 从 data/registry.json 生成）；
 *   - 命中 → 301 到 /{lang}/p/{owner}--{repo}/（例如 /skills/open-design → /p/nexu-io--open-design/）；
 *   - 未命中（含仓库名歧义的 mcp-server / skills / awesome-mcp-servers）→ 301 到 /{lang}/all/。
 *
 * 其余路径直接 next()，不触碰任何现有页面、重定向或缓存行为。
 * 映射更新只改 build-skills-map.mjs（重新生成 JSON），不要在这里硬编码 slug。
 */
import SKILLS from './_skills-map.json';

const SKILLS_PATH = /^\/(?:(en|ja|ko)\/)?skills(?:\/(.*))?$/;
const VS_PATH = /^\/(?:(en|ja|ko)\/)?vs(?:\/.+)?$/;

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  const m = url.pathname.match(SKILLS_PATH);
  if (m) {
    const lang = m[1] || '';
    const prefix = lang ? '/' + lang : '';
    let key = (m[2] ?? '').replace(/\/+$/, '');
    try { key = decodeURIComponent(key); } catch { /* 非法编码保留原样，走兜底 */ }
    key = key.trim().toLowerCase();

    const slug = key ? SKILLS[key] : null;
    const target = slug ? `${prefix}/p/${slug}/` : `${prefix}/all/`;
    return Response.redirect(new URL(target, url.origin).toString(), 301);
  }

  const vm = url.pathname.match(VS_PATH);
  if (vm) {
    const res = await next();
    if (res.status !== 404) return res;
    const lang = vm[1] || '';
    const prefix = lang ? '/' + lang : '';
    return Response.redirect(new URL(`${prefix}/all/`, url.origin).toString(), 301);
  }

  return next();
}
