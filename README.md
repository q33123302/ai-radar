# ai.dengwolai.com — 每日开源 AI 雷达

四语（中 / 英 / 日 / 韩）每日更新的 MCP Server · Agent Skill · 开源 AI 工具聚合站。
Astro 静态输出，Cloudflare Pages 托管，GitHub Actions 每日增量构建。

## 为什么不是又一个 GitHub 列表

- **四道准入门**：README ≥ 1500 字且含安装段、Star 或活跃度达标、简介非空壳、能解析出可执行配置块。任一不过不进列表。
- **四语真翻译**：每条都有一句话摘要 + 问题说明 + 功能点，四语各自生成，不套模板、不机翻标题。
- **机械防幻觉**：LLM 生成的 `source_quote` 必须在 README 原文里**字面出现**，否则整条丢弃。
- **可核对的原文摘录**：每个详情页附 README 原文片段，摘要与原文并排。

竞品实测（2026-12-05）：glama 136,743 条纯英文；mcpmarket 58,620 条六语 hreflang 但正文是英文（伪本地化）；mcp.so 21,000 条有 ja/zh 真翻译但 `/ko/` 404、sitemap 不提交本地化页；pulsemcp 已停止收录；smithery 关停 MCP Proxy。

## 目录

```
src/
  i18n/site.ts       四语路由 + UI 文案（LANGS / langAlternates 与主站同构）
  i18n/about.ts      关于页四语文案
  lib/registry.ts    构建期读 data/，含索引分层与薄页判定
  lib/urls.ts        sitemap 与 IndexNow 共用的 URL 清单
  layouts/Base.astro head（canonical + 四语 hreflang + robots）
  components/        HomeView / ListView / ProjectView / DailyView / ProjectCard
  pages/             中文根路径 + [lang]/ 四语镜像 + 分语种 sitemap
scripts/
  radar/lib.mjs      GitHub 请求（ETag 缓存 + 限速）、README 解析、客户端/安全/分类推断
  radar/fetch.mjs    6 个 Search 查询 → candidates.json
  radar/enrich.mjs   抓 README → enriched.json
  radar/gates.mjs    四道门 + 打分 + 分档 + 幻觉校验（纯函数，selftest 同源验证）
  radar/gate.mjs     调 gates.mjs → gated.json
  radar/i18n.mjs     一次调用输出四语 + source_quote 校验 → data/i18n/*.json
  radar/emit.mjs     合并 → registry.json + daily/<date>.json + state.json
  radar/hf.mjs       二期：HuggingFace API + 量化识别 + 显存估算（纯函数）
  radar/models.mjs   二期：拉模型 → data/models.json
  radar/schema.mjs   zod 契约校验（CI 必过）
  radar/selftest.mjs 31 条自检，无网络依赖
  indexnow.mjs       推 Bing / Yandex / Naver / Seznam
data/
  registry.json      唯一真相源（全量项目）
  daily/<date>.json  当日增量
  i18n/<slug>.<lang>.json  四语摘要分片
  models.json        二期模型频道（一期 enabled=false）
  state.json         去重水位 + 运行历史
```

## URL 结构

| 路径 | 说明 |
|---|---|
| `/` `/en/` `/ja/` `/ko/` | 首页（今日雷达） |
| `/p/<slug>/` | 项目详情（slug = `owner--repo`，语言无关） |
| `/c/<category>/` | 分类 |
| `/for/<client>/` | 客户端筛选（claude-desktop / cursor / vscode / cli / cline / windsurf） |
| `/t/<tag>/` | 标签（少于 3 个项目的标签不生成） |
| `/daily/<YYYY-MM-DD>/` | 每日汇总（当日新增 < 3 个不生成） |
| `/all/` | 全部项目 |
| `/sitemap-index.xml` → `/sitemap-{zh,en,ja,ko}.xml` | 分语种 sitemap，每条带四语 `xhtml:link` |

## 防薄内容规则

**四道准入门**（`scripts/radar/gate.mjs`，与 `/about/` 公开文案一致）

1. README 去徽章后 ≥ 1500 字符，且含安装/配置段
2. Star ≥ 20，或 Star ≥ 5 且 60 天内有提交，或 7 天内新建且 Star ≥ 3
3. 描述 ≥ 40 字符，且 topics 命中 `mcp|agent|skill|llm|claude|cursor`
4. README 中能解析出至少一个可执行配置块（`mcpServers` JSON 或 `npx/uvx/docker/pip` 命令）

**三档索引分层**（`src/lib/registry.ts` 的 `indexable()`）

| 档 | 条件 | 索引 |
|---|---|---|
| A | score ≥ 70 且（Star ≥ 100 或当日 Top 20） | 四语全部进 sitemap |
| B | 过门且 score 40–69 | 中/英进 sitemap；日/韩 `noindex,follow` |
| C | 任一门不过 | 不生成页面 |

**薄页兜底**

- 正文去重后 < 300 字 → `noindex`
- 当日新增 < 3 个 → 不生成日页
- 标签页项目 < 3 个 → 不生成
- 某语摘要缺失 → 该语页面 `noindex`，其余语言不受影响

## 二期接入点：HuggingFace 模型频道

一期**不抓模型数据**，但接入点已经全部就位 —— 二期不需要改架构。

| 已就位 | 位置 | 状态 |
|---|---|---|
| API 封装（限额 / 重试 / 节流） | `scripts/radar/hf.mjs` | 已测：500 次 / 5 分钟，无需 key |
| 字段映射（参数量 / 量化 / 协议 / 管线） | `hf.mjs` 的 `toModelEntry` | `safetensors.total` 直给参数量 |
| 量化识别 | `hf.mjs` 的 `detectQuantization` | GGUF / AWQ / GPTQ / EXL2 / MLX / INT4 / INT8 / FP16 / BF16 |
| 显存下限估算 | `hf.mjs` 的 `estimateVram` | 权重 + 8k KV cache，标注 lower-bound |
| 抓取入口 | `npm run radar:models` → `models.mjs` | 可直接运行 |
| 数据契约 | `data/models.json` + `schema.mjs` | 校验已接入 `npm run validate` |
| 四语路由 | `/models/` `/en/models/` `/ja/models/` `/ko/models/` | 一期渲染 noindex 占位页 |
| 四语文案 | `src/i18n/models.ts` | 已齐 |

**启用步骤**（二期）：

```bash
npm run radar:models          # 填 data/models.json，enabled 自动置 true
npm run validate
npm run build                 # 占位页自动变成真实列表 + 详情页
```

**回退**：把 `data/models.json` 的 `enabled` 改成 `false`，页面退回占位页，详情页全部消失。

一期为什么不做模型页：HF 每天新增几百个模型，其中大量是无 README 的微调试验品。要么按同样标准设门槛（参数量 + 量化信息）后只剩很少几条，要么放进来就是薄页。二期的准入门已写在 `models.mjs` 的 `gateModel` 里。

## 自检

```bash
npm test        # 等价 npm run selftest
```

31 条断言，覆盖两条命门：

- **四道准入门**：该拦的必须拦住（README 太短、零 star 不活跃、描述空壳、无可执行配置），该放的必须放行（新项目 3 star、有命令但没安装章节）
- **摘要幻觉校验**：原文逐字引用通过、改一个词拒绝、过短引用拒绝、大小写空白不敏感
- **薄页阈值**：中文 80 字 / 英文 200 字符，同一份内容在中英判断不同
- **HF 量化与显存**：GGUF / AWQ 识别、无标记返回 null（不猜）、7B BF16 落在 13–17 GB、无参数量返回 null

无网络、无 token、不读写 `data/`。CI 里跑在 build 之前。

## 本地运行

```bash
npm install

# 只跑数据流水线（需要 GitHub token，否则 60/h 会被限速）
export GITHUB_TOKEN=ghp_xxx          # Windows: $env:GITHUB_TOKEN="ghp_xxx"
npm run radar

# 校验 + 构建
npm run validate
npm run build
npm run preview
```

无 `LLM_API_KEY` 时 `i18n.mjs` 降级：只用 GitHub description 生成中文摘要，日/英/韩不生成（页面自动 noindex）。站点仍可构建。

## 部署

**账号必须用 `Q77683209@gmail.com` / `aebedf4cfc87e8ba6d98f7954d28cb48`** —— `dengwolai.com` 的 zone 在这个账号下。另一个账号 `353c8b03…`（tenxun2022）虽然有历史 Pages 项目，但拿不到 dengwolai.com 的 DNS。

```bash
wrangler login          # 授权时选 Q77683209 账号
wrangler pages project create ai-radar --production-branch=main
wrangler pages deploy dist --project-name=ai-radar --branch=main
```

生产域名：`https://ai-radar-ctr.pages.dev`

### 自定义域 `ai.dengwolai.com`

Pages 的 OAuth scope 不含 `dns_records`，所以绑定域名后**DNS 记录必须在 Dashboard 手动加一次**：

| 字段 | 值 |
|---|---|
| Type | `CNAME` |
| Name | `ai` |
| Target | `ai-radar-ctr.pages.dev` |
| Proxy | **Proxied（橙云）** |

绑定走 API（需要 `pages:write`，OAuth 已含）：

```bash
curl -X POST "https://api.cloudflare.com/client/v4/accounts/aebedf4cfc87e8ba6d98f7954d28cb48/pages/projects/ai-radar/domains" \
  -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"ai.dengwolai.com"}'
```

DNS 记录加好后状态会从 `initializing → pending → active`，证书由 Google Trust Services 自动签发（约 3–10 分钟）。

### 本机验证注意

本机 TUN 网络对新建子域会返回假 NXDOMAIN，`Resolve-DnsName` / 浏览器都会失败。验证线上内容要绕过本机 DNS：

```bash
curl --resolve ai.dengwolai.com:443:172.67.215.86 https://ai.dengwolai.com/
```

## CI 需要的 Secrets

| Secret | 用途 |
|---|---|
| `RADAR_GH_TOKEN` | GitHub PAT，public repo 只读即可（5000/h） |
| `RADAR_LLM_KEY` / `RADAR_LLM_BASE` | OpenAI 兼容端点，默认 DeepSeek |
| `CF_API_TOKEN` / `CF_ACCOUNT_ID` | Cloudflare Pages 部署 |

`vars.RADAR_LLM_MODEL` 可选，默认 `deepseek-chat`。

## 配额预算

| 环节 | 每日调用 | 限额 |
|---|---|---|
| GitHub Search | 6 | 30/min（PAT） |
| GitHub README | ≤ 500（ETag 304 不计数） | 5000/h |
| LLM 四语 | ≤ 200（一次调用出四语） | `DAILY_BUDGET` |
| IndexNow | 当日增量 URL | 10000/批 |

## 上线后的 SEO 动作

1. GSC 提交 `sitemap-index.xml`（四语会自动展开）
2. **Naver Search Advisor 提交 sitemap** —— IndexNow 能推发现，但 Naver 主索引仍需站点验证 + sitemap 提交
3. Bing Webmaster 提交（IndexNow 的 key 验证会复用同一文件）
4. 观察 2–4 周：把 GSC 里有展现的 B 档日/韩页，把 `gate.tier` 提到 A 转正

## 与主站的关系

- 复用主站 `LANGS` / `langAlternates` / `SITE_UI` 的结构约定与 IndexNow key
- 主站是单文件 sitemap 且无 hreflang；本站改为分语种 sitemap + `xhtml:link`
- 主站工具页保持英文（`locales.ts` 注释：「不做半成品翻译」）；本站详情页做真四语，所以准入门更严
