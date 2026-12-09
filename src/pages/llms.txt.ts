import type { APIRoute } from 'astro';
import { projects } from '../lib/registry';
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

  const body = `# AI 开源雷达 (AI Open Radar)

> 每日实测 MCP Server 的上下文成本：真跑 initialize + tools/list，
> 用 o200k_base 精确计数工具数与常驻 token。四语（中/英/日/韩）。
> 子站，主站 https://dengwolai.com

## 事实
- 收录 ${all.length} 个项目，A 档 ${aTier} 个；真机实测 ${probed} 个
- 项目页：\`/p/{owner}--{repo}/\`（owner 与仓库名之间是双横杠）
- 实测数据来自真实 MCP 握手，不是 README 估算；README 声明数与实测常有出入

## 核心页面
- [实测榜 ${probed} 个](https://ai.dengwolai.com/lab/)：工具数 / token / 单工具单价
- [Token 计算器](https://ai.dengwolai.com/token/)：粘贴 mcpServers，算常驻开销
- [配置互转](https://ai.dengwolai.com/convert/)：Claude/Cursor/VS Code/Codex 互转
- [组合生成器](https://ai.dengwolai.com/builder/)：按客户端 + 场景推荐 3-5 个
- [全部项目](https://ai.dengwolai.com/all/)
- [分类](https://ai.dengwolai.com/c/dev-tools/)：dev-tools / data / browser / search / productivity

## 索引口径
A 档四语全进 sitemap；B 档日/韩暂 noindex，获得搜索展现后再升档。
纯训练爬虫（GPTBot / ClaudeBot / CCBot）禁止，搜索引用爬虫放行。
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
