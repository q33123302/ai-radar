# MCP 实测流程（全部上云）

> **2026-12-07 起的硬规则：实测、批测一律在 InstaBox 云机器跑，本机不跑探针。**
>
> 本机只负责：写代码、构建、部署、改数据。

## 为什么

| 问题 | 本机跑 | 云机器跑 |
|---|---|---|
| npx 下载 | 吃本地磁盘，`~/.npm/_npx` 越积越多 | `/data/batch` 随时删 |
| 孤儿进程 | 起过 18847 端口占一小时（pascal 那次） | 整台机器可重置，不影响你 |
| 网络 | 慢，每个包几十 MB | 机房带宽 |
| 并发 | 抢占开发资源 | 完全隔离 |

## 机器

```
id      m_agrc7yd6is2sph3yrz46h4rlmy
name    box-7ade8b2e
配置     4 vCPU / 8GB / Debian 13 / node 22.23.3 / 16G 空闲
API     https://api.instabox.sh（X-API-Key，在 .env.local）
```

## 日常：测 1 个

```bash
npm run probe:cloud -- <owner/repo> "<command>" [--env=K=V]
```

例：

```bash
npm run probe:cloud -- microsoft/playwright-mcp "npx -y @playwright/mcp@latest --headless"

npm run probe:cloud -- firecrawl/firecrawl-mcp-server "npx -y firecrawl-mcp" \
  --env=FIRECRAWL_API_KEY=placeholder
```

输出直接落盘到 `data/lab/<slug>.json`（与本地探针同格式）。

## 批量：测一批

编辑 `scripts/radar/cloud-batch.mjs` 的 `TARGETS`，然后：

```bash
npm run probe:batch
```

结果存 `data/lab/cloud-batch.json`，再拆成单文件：

```bash
npm run lab:merge
```

## 发布

```bash
npm run lab:publish     # lab:rebuild → build → gate
npx wrangler pages deploy dist --project-name=ai-radar --branch=main
```

`lab:rebuild` 会把 `data/lab/*.json` 聚合成 `data/lab.json` ——
**这一步不能漏**，`LabView.astro` 读的是汇总文件，不是分散文件。

## 口径

- **tokenizer**：`o200k_base`（js-tiktoken），真实 BPE 计数
- **不要用** `bytes / 3.6`：实测高估 21–29%
- 页面必须标注口径：`o200k_base tokenizer 精确计数`

## 失败也要留

跑不通的如实记为失败，写清 `phase` 和 `error`：

- `exit 1` → 包名不对或已废弃
- `tools/list` → 服务端校验 Key，拒绝了占位值
- `timeout` → 挂死

**保留失败记录比删掉有用** —— 别人踩同样的坑能搜到。

## 已知失败项（截至 2026-12-07）

| 项目 | 原因 |
|---|---|
| `modelcontextprotocol/server-fetch` | 包已废弃（官方 2025 年移除） |
| `modelcontextprotocol/server-git` | 同上 |
| `modelcontextprotocol/server-sqlite` | npm 包名不对（应用 `uvx mcp-server-sqlite`） |
| `linear/linear-mcp` | 需 OAuth，占位值过不了 |
| `GLips/figma-context-mcp` | 挂死（exit 0 无响应） |
| `cloudflare/mcp-server-cloudflare` | 需真实 API Token |
| `docker/mcp-server` | 需 Docker socket |
| `stripe/agent-toolkit` | 需真实 Secret Key |
| `redis/mcp-redis` | 需 Redis 实例 |
| `qdrant/mcp-server-qdrant` | 需 Qdrant 实例 |
