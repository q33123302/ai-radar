import type { APIRoute } from 'astro';
import { projects, allProjects } from '../lib/registry';
import { loadLab } from '../lib/lab';

/**
 * /llms.txt
 *
 * 目标是「给 AI 爬虫一份 30 秒能读完的站点地图 + 事实定义」。
 * Google 官方明确说忽略它，所以这里不放任何排名期望 ——
 * 只服务 Perplexity / Claude / ChatGPT 这类会主动读 llms.txt 的检索器。
 *
 * 控制在 30 行以内：越长越没人读完，模型截断后反而丢失关键定义。
 */
export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';
  const all = projects();
  const probed = [...loadLab().values()].filter((s) => s?.ok && s?.exact_tokens).length;
  const aTier = all.filter((p) => p.gate.tier === 'A').length;
  const bTier = all.filter((p) => p.gate.tier === 'B').length;
  /**
   * 「收录」和「候选」必须分开写。
   * registry 里是全部抓取过的候选（含 tier C 与待定），projects() 只返回已发布的 A/B 档。
   * 之前只写一个 294，AI 引用时会和站内「全部项目」的 605 对不上，看起来像两套数据。
   */
  const candidates = allProjects().length;

  const body = `# AI 开源雷达 (AI Open Radar)

> 每日实测 MCP Server 的上下文成本：真跑 initialize + tools/list，
> 用 o200k_base 精确计数工具数与常驻 token。四语（中/英/日/韩）。
> 子站，主站 https://dengwolai.com

## 事实
- 已发布 ${all.length} 个项目（A 档 ${aTier} / B 档 ${bTier}），候选池 ${candidates} 个；真机实测 ${probed} 个
- 项目页：\`/p/{owner}--{repo}/\`（owner 与仓库名之间是双横杠）
- 实测数据来自真实 MCP 握手，不是 README 估算；README 声明数与实测常有出入

## 核心页面
- [实测榜 ${probed} 个](https://ai.dengwolai.com/lab/)：工具数 / token / 单工具单价
- [Token 计算器](https://ai.dengwolai.com/token/)：粘贴 mcpServers，算常驻开销
- [配置互转](https://ai.dengwolai.com/convert/)：Claude/Cursor/VS Code/Codex 互转
- [组合生成器](https://ai.dengwolai.com/builder/)：按客户端 + 场景推荐 3-5 个
- [全部项目](https://ai.dengwolai.com/all/)
- [全部分类](https://ai.dengwolai.com/c/)：按用途浏览（dev-tools / data / browser / search / productivity …）
- [按客户端](https://ai.dengwolai.com/for/)：Claude / Cursor / VS Code / Codex …
- [实测对比](https://ai.dengwolai.com/vs/)：同场景竞品横评（工具数 / token / 配置差异）

## 索引口径
只有真机实测跑通（ok:true）且该语种本地化文案存在的项目页，才在该语种进 sitemap 并 index（另保留少量 GSC 有真实展示/点击的页面）；未实测或该语种缺文案的页面维持 noindex，实测通过并补齐文案后自动转正。
对比页只收录人工白名单核准的同场景竞品，且双方在该语种均可索引时才 index。
纯训练爬虫（GPTBot / ClaudeBot / CCBot）禁止，搜索引用爬虫放行。
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
