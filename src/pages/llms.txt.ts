import type { APIRoute } from 'astro';
import { registry, projects, localized } from '../lib/registry';
import { vsPairs } from '../lib/vs';

/**
 * llms.txt —— 给 AI 搜索/爬虫的站点说明。
 *
 * 参照主站 dengwolai.com 的做法：用一个纯文本事实清单说明「这个站是什么、
 * 有什么、边界在哪」。对生成式搜索（ChatGPT / Perplexity / Claude）来说，
 * 这比让他们去解析 900 个 HTML 页面更有效，也减少误引。
 *
 * 数字全部从 registry 实算，不写死 —— 写死的数字三天后就过期。
 */
export const GET: APIRoute = async ({ site }) => {
  const origin = site?.origin ?? 'https://ai.dengwolai.com';
  const reg = registry();
  const all = projects();

  const withConfig = all.filter((p) => p.install.configs.length > 0).length;
  const withCommands = all.filter((p) => p.install.commands.length > 0).length;
  const tierA = all.filter((p) => p.gate.tier === 'A').length;
  const tierB = all.filter((p) => p.gate.tier === 'B').length;
  const pairs = vsPairs();

  // 目录里 star 最高的 12 个，作为「值得先看」的清单
  const top = all
    .slice()
    .sort((a, b) => b.metrics.stars - a.metrics.stars)
    .slice(0, 12)
    .map((p) => {
      const zh = localized(p.slug, 'zh');
      const line = zh?.one_liner ?? p.repo.full_name;
      return `- [${p.repo.full_name}](${origin}/p/${p.slug}/)：${line}`;
    });

  const body = `# AI 开源雷达（AI Open Radar）

> 每日从 GitHub 公开数据中筛选新发布的 MCP Server、Agent Skill 与开源 AI 工具，
> 附中/英/日/韩四语摘要、适用客户端标签、可直接复制的配置 JSON 与安装命令。
> 本站是 DengWoLai（dengwolai.com）的子站，域名 ai.dengwolai.com。

## 事实清单

- 站名：AI 开源雷达；域名 ${origin}
- 当前收录 **${reg.counts.total}** 个项目：A 档 ${tierA} 个、B 档 ${tierB} 个
- 其中 **${withConfig}** 个带可直接粘贴的 \`mcpServers\` 配置，**${withCommands}** 个带安装命令
  （相当一部分仓库是纯 CLI 工具，本身没有 JSON 配置 —— 这不是缺失，是事实）
- 每日抓取一次，四道准入门槛：README 去徽章后 ≥1500 字符且含安装/配置段；
  Star 与活跃度达标；简介 ≥40 字符且 topics 命中 mcp/agent/skill/llm；
  能解析出至少一个配置块或安装命令。任一不通过就不入库。
- **索引分层**：A 档四语全部进 sitemap；B 档的日/韩页面暂标 noindex，
  等获得搜索展现再升档。所以 sitemap 里各语言的 p/ 数量不同，这是设计而非遗漏。
- 四语路由：中文 \`/\`、英文 \`/en/\`、日文 \`/ja/\`、韩文 \`/ko/\`，互相标注 hreflang。
- 项目详情页路径：\`/p/{owner}--{repo}/\`（owner 与仓库名之间是**双横杠**）。

## 核心工具页（纯前端、不上传数据）

- [MCP 组合生成器](${origin}/builder/)：按「客户端 + 场景」推荐 3–5 个不冲突的 MCP Server，
  估算常驻上下文占用，并按目标客户端输出不同格式的配置
- [配置互转](${origin}/convert/)：Claude Desktop / Claude Code / Cursor / VS Code /
  Codex / Gemini CLI / Windsurf 之间互转。真实差异：VS Code 用 \`servers\` 而非
  \`mcpServers\`；Codex 是 TOML 的 \`[mcp_servers.x]\`，远程服务靠 \`url\` 识别、
  自定义头写 \`http_headers\`；Windsurf 用 \`serverUrl\`，Gemini CLI 用 \`httpUrl\`
- [Token 成本计算器](${origin}/token/)：粘贴任意 \`mcpServers\` JSON，算出服务器数、
  工具数、常驻 token 与占上下文比例
- [实测区](${origin}/lab/)：6 个知名 MCP Server 的 README 解析实测结果，**包含失败案例**

## 对比页

按「同分类且共享标签」生成的客观对比，只呈现 GitHub 一手字段，不写主观评测：

${pairs.slice(0, 12).map((p) => `- [${p.a.repo.full_name.split('/')[1]} vs ${p.b.repo.full_name.split('/')[1]}](${origin}/vs/${p.slug}/)`).join('\n')}

## 数据口径与已知边界

- **不做主观评测**：详情页只有 GitHub 一手字段（star、协议、传输方式、客户端、工具数、
  配置块）与本项目的摘要，没有打分排名
- 摘要由 LLM 生成，并经 \`source_quote\` 校验：引用必须**逐字**出现在 README 中，
  否则整条摘要丢弃（宁可留空也不编）
- \`tool_count\` 来自 README 自述，可能与实际版本有偏差（实测同一项目可差 3 倍），
  因此 Token 估算给的是**量级区间（±55%）**而非精确值
- 安装命令已合并 README 里的 \`\\\` 续行；带省略号或只有动词的残句会被丢弃

## 值得先看的项目

${top.join('\n')}
`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
