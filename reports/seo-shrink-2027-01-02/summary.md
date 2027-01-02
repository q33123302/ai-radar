# ai.dengwolai.com 止血与索引面重度收缩（2027-01-02）

## 一、390 个 GSC 404 的来源（GSC 快照 2026-12-28）

| 形态 | 数量 | 说明 |
|---|---:|---|
| `/p/<单横线旧 slug>` | 235 | 迁移前 slug 格式（`owner-repo`），现行是 `owner--repo` |
| `/p/<双横线，已下线>` | 14 | 已删除项目；其中 11 条带 `?__pvhp=1` |
| `/t/<tag>/` | 101 | 旧标签页（4 条带 `?__pvhp=1`） |
| `/vs/<pair>/` | 19 | 旧对比页 |
| `/lab/<slug>/` | 19 | 旧 lab 详情页（9 条带 `?__pvhp=1`） |
| `/daily/…` | 1 | 旧日期页（带 query） |
| 其他 | 1 | — |
| **合计** | **390** | |

**现状（2027-01-02 逐条实测）**：390/390 全部已是 **301**，没有一条仍 404。GSC 的 404 是 12-28 快照，滞后于线上已加的 301 规则。

- `/p/*`（未知/旧 slug）→ 301 到 `/{lang}/all/`（Cloudflare 边缘规则，不在 repo 内）
- `/t/*` → `_redirects` 301 到 `/{lang}/all/`
- `/vs/*` 不存在 → `functions/_middleware.js` 301 到 `/{lang}/all/`
- `/lab/:slug` → `_redirects` 301 到 `/p/:slug`
- 旧单横线 slug 已有 235 条 301 覆盖

**处置决定**：已下线的旧项目路径统一 **301 到聚合页 `/all/`**（保留权重），**不改 410**（410 会让历史外链权重清零）。清单见 `404-urls-390.csv`。

**站内死链**：`npm run audit:bugs` 的「内链 404」检查 = 0。

## 二、索引面重度收缩（严格白名单）

白名单（仅四类，`src/lib/index-policy.ts`）：
1. 4 个语种首页 `/`、`/en/`、`/ja/`、`/ko/`
2. `/all/` 仅中文版（GSC 14 展示）
3. `data/gsc-keep.json` 命中的项目页
   - 2027-01-02 新增：`en/441777523--gemini-local-master-hub`（108 展示）、`en/modelcontextprotocol--server-fetch`（14 展示）
   - 原 29 条白名单全部对应已下线项目（与 registry 重合 0 条）
4. 无其他

其余全部 `noindex,follow`（页面保持 200，不删除）。

## 三、改动文件

| 文件 | 改动 |
|---|---|
| `src/lib/index-policy.ts`（新） | 白名单判定 `isWhitelistedIndexPath(lang, path)` |
| `src/layouts/Base.astro` | 非白名单强制 `noindex,follow`；noindex 页不输出 hreflang |
| `src/lib/registry.ts` | `isProjectIndexable` 改为严格白名单（只认 gsc-keep） |
| `src/lib/urls.ts` | `siteUrls` 出口按白名单过滤 indexable（sitemap/IndexNow 同源） |
| `src/pages/all.astro` | `/all/` 的 altLangs 限定为 `['zh']` |
| `src/lib/seo.ts` | Top1 页专属 title/desc（按搜索词 gemini local master hub） |
| `data/gsc-keep.json` | 新增 2 个现存 Top 页白名单条目 |
| `data/i18n/441777523--gemini-local-master-hub.en.json` | 英文 one-liner 强化 |

## 四、构建与校验

- build：575 页；HTML 总数 574（index.html）
- index,follow：**7** 页；noindex：**567** 页
- sitemap 总 URL：**7**（zh 2 / en 3 / ja 1 / ko 1）；改动前 480
  - 7 条全部 200、self-canonical、index,follow；0 条 noindex/301/404
- `gate-build` 通过；`audit:bugs` 硬伤 0 / 软伤 0
- Top1 页新 title：`gemini local master hub: 53 local tools for Gemini`
