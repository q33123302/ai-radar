import type { APIRoute } from 'astro';

/**
 * robots.txt。
 *
 * 分两类处理 AI 爬虫，因为用途完全不同：
 *
 *   检索型（放行）—— 抓取结果会出现在 AI 搜索回答里，带出处链接。
 *   这是本站主要的 AI 曝光来源，禁掉等于把自己从 AI 搜索里删掉。
 *
 *   纯训练型（禁止）—— 内容并入模型权重，不产生引用和流量。
 *   不参与训练不影响搜索收录。
 *
 * Sitemap 行指向 /sitemap-index.xml（200 的最终地址），
 * 不指向 /sitemap.xml —— 那个是 301，规范的 sitemap 声明应给最终 URL。
 * /sitemap.xml 单独用 _redirects 做 301 兜底，供只会试默认名的爬虫用。
 */
export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';

  const body = `# AI 开源雷达 —— MCP Server 真机实测库
# 检索型 AI 爬虫放行；纯训练爬虫禁止（不影响搜索收录）
# llms.txt: ${origin}/llms.txt

# Google / Bing 读索引型；百度不认索引型（"索引型不予处理"），
# 必须把 4 个具体 sitemap 也列出来，否则百度拿不到任何 URL 清单。
Sitemap: ${origin}/sitemap-index.xml
Sitemap: ${origin}/sitemap-zh.xml
Sitemap: ${origin}/sitemap-en.xml
Sitemap: ${origin}/sitemap-ja.xml
Sitemap: ${origin}/sitemap-ko.xml

User-agent: *
Allow: /

# ── AI 检索 / 引用型：放行 ──
# 输出会带出处链接，是本站主要的 AI 流量来源
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: Claude-User
Allow: /

# ── 纯训练型：禁止 ──
# 并入模型权重不产生引用和流量；禁止不影响搜索收录
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: CCBot
Disallow: /

# ── 脏参数 ──
# 旧 pvuv.ai 统计脚本会给页面追加 ?__pvhp=1，GSC 已收录过这类 URL。
# 脚本已删除；现在由边缘 301 规则把 ?__pvhp= 去参到干净路径（/path?__pvhp=1 → /path），
# 不再用 Disallow 拦 Googlebot —— 得让它能抓到 301，旧参数 URL 才能被清掉。
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
