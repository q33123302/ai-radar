# 选题库（GitHub Issues 实测挖掘）

> 生成方式：GitHub Search API，按 reactions 排序。**不是猜关键词，是数真实问题。**
> 数据源：`data/painpoints.json`，脚本：`scripts/radar/mine-painpoints.mjs`

---

## 一、最强信号：上下文爆炸

抓到的高反应 issue：

| reactions | issue |
|---|---|
| **377★ / 89💬** | Allow MCP tools to be available only to subagent |
| **225★ / 90💬** | MCP Tool Filtering: Allow Selective Enable/Disable of Individual Tools |
| **109★ / 27💬** | Feature Request: **Lazy Loading** for MCP Servers and Tools（**95% context reduction**）|
| **85★ / 11💬** | Add mcp search tool, reduce mcp tool occupying a lot of context |

**结论**：这不是我推测的需求，是四个高赞 issue 反复在喊同一件事 ——
「装多了 MCP 上下文就爆」。而全网没有站给出**精确数字**。

### 立刻能做
`/token/` 已经有估算器，加上我们**真机实测的 token 数据**（context7 777 tok/tool、
filesystem 260、playwright 236），直接产出这组页面：

| 页面 | 标题（zh） | 承接词 |
|---|---|---|
| `/token/` 已有 | MCP Token 计算器：算清 mcpServers 吃掉多少上下文 | mcp token cost / mcp 占用多少上下文 |
| **新增** `/token/#how-many` | 装 5 个 MCP 会吃掉多少上下文？（实测数据） | how many tokens do mcp servers use |
| **新增** `/lab/stack-budget` | MCP 上下文预算表：200K 窗口装几个不爆 | mcp context window budget |

---

## 二、第二强：客户端配置不通用

| reactions | issue |
|---|---|
| **4★ / 11💬** | MCP Server Shows **"0 Tools Enabled"** in Cursor v1.1.6 |
| **2★ / 7💬** | **ENXIO error** when using --mcp-config or --settings flags in VS Code/Cursor |
| **5★ / 6💬** | per-agent MCP config support for Cursor (and all non-Claude) |

**Codex TOML 相关 219 条 issue**、**客户端配置差异 149 条**。

### 立刻能做
`/convert/` 已支持四格式互转，把它做成**问题页**：

| 页面 | 标题（zh） | 承接词 |
|---|---|---|
| `/convert/` 已有 | MCP 配置互转：Claude / Cursor / Codex TOML 本地转换 | mcp config converter |
| **新增** `/faq/cursor-0-tools` | Cursor 装了 MCP 却显示 0 Tools：4 个原因 | cursor mcp 0 tools |
| **新增** `/faq/vscode-enxio` | VS Code / Cursor 报 ENXIO error 怎么修 | vscode mcp enxio error |
| **新增** `/faq/vscode-servers` | VS Code 的 `servers` 和 `mcpServers` 有什么区别（粘错了不生效） | vscode mcp servers vs mcpServers |
| **新增** `/faq/codex-toml` | Codex `config.toml` 写 MCP：完整示例与 5 个坑 | codex config.toml mcp_servers |

---

## 三、Windows 特有坑（3811 条 issue）

高频原因（结合我们的实测）：`npx` 在 Windows 必须走 `cmd /c`、路径带空格要引号、
`%APPDATA%` 路径写法。

| 页面 | 标题 |
|---|---|
| **新增** `/faq/windows-npx` | Windows 下 MCP 启动失败：`npx` 要包 `cmd /c` |

---

## 四、Reddit / Issues 回帖模板（拿流量的正路）

**原则**：只回「我真的测过」的问题，先给答案，再提工具，不硬广。

### 模板 A：有人问「MCP 吃多少 token」

> 实测过几个，给你真实数字（不是估的）：
> - `context7`：2 个 tool，schema 5.6KB → **约 1,555 token** 常驻
> - `@modelcontextprotocol/server-filesystem`：14 个 tool → **约 3,643 token**
> - `playwright-mcp`：25 个 tool → **约 5,889 token**
>
> 换算大概 **236–777 token/tool**，取决于 schema 复杂度。所以装 5 个中等 MCP
> 就是 15k–20k 常驻，200K 窗口直接少 10%。
>
> 注意：**README 写的工具数经常不准** —— `filesystem` README 说 7 个，`tools/list`
> 实际返回 14 个。要找精确值得真的起进程跑 `initialize` + `tools/list`。
>
> 我做了个本地计算器（不上传配置）：`ai.dengwolai.com/token/`，也能直接粘 config.toml。

### 模板 B：有人问「Codex 怎么配 MCP」

> Codex 用 TOML，不是 JSON，写在 `~/.codex/config.toml`：
>
> ```toml
> [mcp_servers.filesystem]
> command = "npx"
> args = ["-y", "@modelcontextprotocol/server-filesystem", "/path"]
>
> [mcp_servers.github]
> url = "https://api.githubcopilot.com/mcp/"
> http_headers = { "Authorization" = "Bearer ghp_xxx" }
> ```
>
> 三个坑：①远程服务靠 `url` 自动识别，**不要写 `type`**；②自定义头是 `http_headers`
> 不是 `headers`；③env 用子表 `[mcp_servers.x.env]`。
>
> 从 Claude 的 JSON 转过来容易漏字段，我做了个本地互转器（不上传 key）：
> `ai.dengwolai.com/convert/`

### 模板 C：Cursor 显示 0 Tools

> 常见四个原因：①`mcp.json` 根键写成了 `servers`（那是 VS Code 的写法）；
> ②`command` 用了相对路径，Cursor 工作目录不同 → 找不到；③Windows 下 `npx`
> 需要 `cmd /c` 包一层；④server 启动就退（看 Cursor 的 MCP 日志里的 stderr）。
>
> 把配置贴给我我可以帮你看哪条不对。

**关键**：模板里带的是**我们真机实测的数字**（777/260/236 tok/tool，README 7 vs 实际 14），
这是别家抄不走的交叉信源 —— AI 搜索引用时最吃这种。

---

## 五、Reddit 实测：只有 r/mcp 有效

用真实浏览器抓了 7 个社区 top/week（Reddit 已封 JSON 端点，返回 403，必须走浏览器）：

| 社区 | 结果 | 判定 |
|---|---|---|
| **r/mcp** | 28 帖，**8–10 条 MCP 实质讨论** | ✅ **唯一有效来源** |
| r/ClaudeAI | 27 帖，MCP 相关 **1 条**（且是误匹配） | ❌ 泛讨论（婚姻/修车/模型发布） |
| r/cursor | **3 帖**，全是品牌改版吐槽 | ❌ 无 MCP 内容 |
| **r/gemini** | 「Gemini Exchange」—— **加密货币交易所**，非 AI | ⚠️ **号错了**，AI 在 r/GeminiAI |
| r/GeminiAI | 3 帖，零 MCP | ❌ 泛讨论 |
| r/codex / r/Antigravity / r/grok | 数据量过小 | ⚠️ 暂不产出 |

**关键纠错**：`r/gemini` 是 Winklevoss 兄弟的交易所，不是 Google Gemini。

### r/mcp 真实热帖（本周 top）

| score | 帖子 | 对我们的意义 |
|---|---|---|
| **128↑ / 69💬** | What are the most useful MCPs you're using? | 选型需求，`/all/?onlyMcp` 可直接承接 |
| **123↑ / 67💬** | I built an MCP server so my agents can hand each other work | 需求信号（agent 协作） |
| **59↑ / 32💬** | MCP going stateless was one of the best things… | 协议演进，可写成技术说明 |
| **41↑ / 16💬** | I benchmarked **Playwright MCP / Chrome DevTools MCP / BrowserSkill MCP / Agent-Browser** across 15 browsers | **直接证明浏览器 MCP 横评有需求** |
| **24↑ / 28💬** | Top three MCP servers? | 同上，选型需求 |

### 由此得到的两个确定选题

1. **`/vs/playwright-mcp-vs-chrome-devtools-mcp`** —— 41↑ 的 benchmark 帖说明有人愿意看，而我们**真机实测**（playwright 25 tools / 5,889 token）正是别人没有的一手数据。
2. **`/lab/` 浏览器 MCP 横评** —— 对 Playwright / Chrome DevTools / Firecrawl 各跑一次 `tools/list`，给出真实工具数 + token + 冷启动，这是 r/mcp 那帖想做但没给出的维度。

---

## 六、执行优先级


| 优先级 | 做什么 | 为什么 |
|---|---|---|
| **P0** | `/token/` 加「装 N 个 MCP 吃多少」实测段 | 四个高赞 issue 都在喊，全网无精确数据 |
| **P0** | `/faq/codex-toml` + `/faq/vscode-servers` | 219 + 149 条 issue，`/convert/` 已有内容可直接复用 |
| **P1** | `/lab/` 继续每天测 1–2 个，累计档案 | 每个实测页都是长期资产 |
| **P1** | `/faq/cursor-0-tools`、`/faq/windows-npx` | 真实报错词，长尾精准 |
| **P2** | Reddit/GitHub 回帖（模板 A/B/C） | 带精准流量 + 自然外链 |
| **P2** | `/vs/` 只对真同赛道生成（已收紧到 2 个） | 避免 Scaled Content Abuse |

---

## 七、不要做的

- ❌ 不要为了日更编「实测体验」，一旦被看穿整站信任归零
- ❌ 不要碰泛大词（AI 工具导航、GitHub 热门项目），转化极低
- ❌ 不要跨品类生成 `/vs/`（已下线 8 个荒诞页）
- ❌ 不要把没配置的项目也塞进 sitemap（已降到 tier C）
