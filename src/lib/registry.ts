/**
 * 数据读取层：构建期读 data/registry.json 与 data/i18n/<slug>.<lang>.json。
 *
 * 唯一真相源是 registry.json；四语摘要按项目分片存放，避免单文件膨胀到几 MB
 * 后每次构建都要整体解析。
 *
 * 索引规则（防薄内容，见 README）：
 *   tier A  → 四语全页，进 sitemap
 *   tier B  → 中文/英文进 sitemap；日文/韩文 noindex,follow（GSC 有展现后再转正）
 *   tier C  → 不生成页面（构建期直接跳过）
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Lang } from '../i18n/site';
import { isGscKeep } from './gsc-keep';

const ROOT = path.resolve(process.cwd());
const DATA = path.join(ROOT, 'data');
const REGISTRY = path.join(DATA, 'registry.json');
const I18N_DIR = path.join(DATA, 'i18n');

export type Tier = 'A' | 'B' | 'C';
export type Client = 'claude-desktop' | 'cursor' | 'vscode' | 'cli' | 'cline' | 'windsurf';

export interface Project {
  id: number;
  slug: string;
  kind: 'mcp-server' | 'agent-skill' | 'ai-tool';
  repo: {
    full_name: string;
    html_url: string;
    homepage?: string;
    default_branch: string;
    license: string | null;
    language: string | null;
    size_kb: number;
  };
  metrics: {
    stars: number;
    forks: number;
    open_issues: number;
    created_at: string;
    pushed_at: string;
    archived: boolean;
    fork: boolean;
  };
  gate: { passed: boolean; score: number; tier: Tier; reasons: string[] };
  category: string;
  tags: string[];
  clients: Client[];
  transport: string[];
  security: {
    needs_api_key: boolean | null;
    runs_local: boolean | null;
    network_access: boolean | null;
    needs_root: boolean | null;
  };
  install: {
    commands: { label: string; cmd: string }[];
    configs: { client: string; format: string; snippet: string }[];
  };
  /** README 里能数出的 tool 数；null = 未标注（组合器的 Token 估算靠它，不编） */
  tool_count: number | null;
  i18n_status: Partial<Record<Lang, 'ok' | 'stale' | 'failed'>>;
  first_seen: string;
  last_seen: string;
}

export interface LocalizedText {
  slug: string;
  lang: Lang;
  one_liner: string;
  problem: string;
  features: string[];
  source_quote: string;
  /** 关键页「解决什么问题 / 怎么配置 / 踩坑结论」——仅有手工核过的页（目前 gemini-local-master-hub）才填 */
  deep?: { solves?: string; setup?: string; pitfalls?: string };
  quality?: { overlap_with_source?: number; review?: string };
}

export interface Registry {
  schema: number;
  generated_at: string;
  counts: { total: number; tier_a: number; tier_b: number; pending: number };
  projects: Project[];
}

let cached: Registry | null = null;

export function registry(): Registry {
  if (cached) return cached;
  if (!fs.existsSync(REGISTRY)) {
    // 空数据也能构建：CI 首跑、本地起站都不该因为缺数据而炸。
    cached = {
      schema: 1,
      generated_at: new Date().toISOString(),
      counts: { total: 0, tier_a: 0, tier_b: 0, pending: 0 },
      projects: [],
    };
    return cached;
  }
  cached = JSON.parse(fs.readFileSync(REGISTRY, 'utf8')) as Registry;
  return cached;
}

/** 只返回会生成页面的项目（tier C 直接排除） */
/** 对外展示的项目（列表 / 首页 / 分类 / 客户端用它）—— 排除 tier C */
export function projects(): Project[] {
  return registry().projects.filter((p) => p.gate.passed && p.gate.tier !== 'C');
}

/**
 * 全部项目，**含 tier C**。
 *
 * 只给详情页路由用。tier C 是「真实项目但不该占索引额度」，
 * 如果连页面都不生成，那些 URL 会 404 —— 比 noindex 更糟（404 累积会拉低整站质量）。
 * 正确做法：页面照常生成，靠 `indexable()` 返回 false 输出 noindex，
 * 同时不进 sitemap、不出现在任何列表里。
 */
export function allProjects(): Project[] {
  return registry().projects;
}

export function projectBySlug(slug: string): Project | undefined {
  return allProjects().find((p) => p.slug === slug);
}

const i18nCache = new Map<string, LocalizedText | null>();

/** 缺某语摘要时返回 null —— 页面据此退回中文并标 noindex */
export function localized(slug: string, lang: Lang): LocalizedText | null {
  const key = `${slug}.${lang}`;
  if (i18nCache.has(key)) return i18nCache.get(key)!;
  const file = path.join(I18N_DIR, `${slug}.${lang}.json`);
  let value: LocalizedText | null = null;
  if (fs.existsSync(file)) {
    try {
      value = JSON.parse(fs.readFileSync(file, 'utf8')) as LocalizedText;
    } catch {
      value = null;
    }
  }
  i18nCache.set(key, value);
  return value;
}

/**
 * 该语言的这一页是否允许被索引。
 * 三条规则叠加，任一不满足即 noindex。
 */
export function indexable(p: Project, lang: Lang): boolean {
  // GSC 白名单：GSC 有真实展示/点击的页面不被一刀切 noindex（数据见 data/gsc-keep.json）
  if (isGscKeep(p.slug, lang)) return true;
  if (p.gate.tier === 'A') return true;
  /**
   * tier C：明确不索引。
   *
   * 之前这里只判 A 和 B —— C 档会落进下面的「B 档」分支，中英文返回 true，
   * 于是被降到 C 的非 AI 项目（音乐播放器、旅游规划器、文件启动器）仍留在 sitemap 里，
   * 等于清库白做。C 档的含义就是「真实项目，但不该占索引额度」。
   */
  if (p.gate.tier === 'C') return false;
  // tier B：日/韩默认 noindex，等 GSC 有展现再改 gate.tier 转正
  if (lang === 'ja' || lang === 'ko') return false;
  return true;
}

/**
 * 薄页兜底：正文去重后不足阈值 → 不索引。
 *
 * 阈值按语种给，不按字符数一刀切：中文/日文/韩文一个汉字承载的信息量约等于
 * 英文 2 个字符，用同一个阈值会把正常的中文摘要全判成薄页。
 *
 * 72 / 180 是实测调下来的：一条合格的摘要 = 一句话（约 20 字）+ 问题说明（约 30 字）
 * + 3 个功能点（约 25 字）≈ 75 字，卡 80 会把刚好合格的判死（xerj 76 字就被误杀）。
 */
/**
 * MCP 强度分级（0–3）。
 *
 * 为什么不能一刀切 `topics 含 mcp`：`nukeop/nuclear`（音乐播放器）的 topics 是
 * `desktop-app, linux, mac, mcp, mcp-server, music, music-player, react` ——
 * MCP 排在第 4 位，说明它只是「顺带支持 MCP」，主业是音乐播放器。
 * 但它既有 mcp topic 又有配置块，用二元判定会把它当成真 MCP 推进首屏。
 *
 * 分级依据（从强到弱）：
 *   3  仓库名里就是 MCP（firecrawl-mcp-server）
 *   3  topics 前 3 位就是 MCP 核心标签（github/github-mcp-server）
 *   2  能解析出真实的 mcpServers 配置块，但标签里没有 MCP
 *   1  标签里有 MCP 但排在后面（顺带支持）
 *   0  只是泛 AI 工具
 */
export function mcpStrength(p: Project): number {
  const name = p.repo.full_name.toLowerCase();
  if (/\bmcp\b/.test(name)) return 3;

  const tags = (p.tags ?? []).map((t) => String(t).toLowerCase());
  const core = ['mcp', 'mcp-server', 'model-context-protocol'];
  const idx = tags.findIndex((t) => core.includes(t));
  if (idx >= 0 && idx <= 2) return 3;
  if (idx >= 0) return 1;

  if (p.install.configs.some((c) => /mcpServers|mcp_servers/i.test(c.snippet))) return 2;
  return 0;
}

/** 是否算「真 MCP」（强度 2 以上） */
export function isTrueMcp(p: Project): boolean {
  return mcpStrength(p) >= 2;
}

/** 有可直接粘贴的配置（比「有命令」硬） */
export function hasConfig(p: Project): boolean {
  return p.install.configs.length > 0;
}

/**
 * 列表/首屏排序权重。
 *
 * 优先级（2026-12 调整）：**已实测 > MCP 强度 > 有配置**
 *
 * 为什么实测要排最前：站的点位是「真机实测的 MCP 工作台」，
 * 一个跑通过 79 个工具、有精确 token 数据的项目，比一个只带 README 配置块的
 * 项目更值得被第一眼看到 —— 前者是本站独有的信息，后者全网都有。
 *
 * 权重设计：实测 +10（一票否决式领先），MCP 强度 ×2（0–6），配置 +1。
 * 同分再按 star，所以实测项目内部仍按热度排。
 */
export function rankScore(p: Project): number {
  const probed = isProbed(p) ? 10 : 0;
  return probed + mcpStrength(p) * 2 + (hasConfig(p) ? 1 : 0);
}

/**
 * 该语言的项目页最终是否允许被索引（页面 noindex 判定与 sitemap 共用同一套规则）。
 *
 * 2026-12-25 回到既定策略（止血）：
 *   1. GSC 白名单（真实展现/点击）直接放行；
 *   2. 只有真机实测 ok:true 且该语种有本地化文案的项目页才 index；
 *      新实测但该语种文案还没生成前保持 noindex，文案补齐后自动转正；
 *   3. 其余未实测项目页（含 tier A/B 齐全译文）一律 noindex + follow、移出 sitemap。
 */
export function isProjectIndexable(p: Project, lang: Lang): boolean {
  // 2027-01-02 止血：严格白名单——只有 GSC 有真实展示/点击（data/gsc-keep.json）的页面才 index。
  // 其余项目页一律 noindex,follow（页面仍 200 可访问，不删除）。
  return isGscKeep(p.slug, lang);
}

/**
 * 薄页兜底：正文去重后不足阈值 → 不索引。
 *
 * 阈值按语种给，不按字符数一刀切：中文/日文/韩文一个汉字承载的信息量约等于
 * 英文 2 个字符，用同一个阈值会把正常的中文摘要全判成薄页。
 *
 * 72 / 180 是实测调下来的：一条合格的摘要 = 一句话（约 20 字）+ 问题说明（约 30 字）
 * + 3 个功能点（约 25 字）≈ 75 字，卡 80 会把刚好合格的判死（xerj 76 字就被误杀）。
 */
export function thinContent(text: LocalizedText | null): boolean {
  if (!text) return true;
  const body = [text.one_liner, text.problem, ...(text.features ?? [])].join('');
  const n = body.replace(/\s+/g, '').length;
  const min = text.lang === 'en' ? 180 : 72;
  return n < min;
}

/**
 * 客户端 → 项目列表。
 *
 * 数据里只有 6 个真实标签（cli / cursor / claude-desktop / vscode / windsurf / cline），
 * 但 2026 年搜索量最大的是 `claude-code` / `codex` / `gemini-cli` 三个 CLI 客户端，
 * 而抓取端从来不会给项目打这三个标签（它们不是 MCP 客户端品牌，而是能跑任意 CLI 的 agent）。
 *
 * 所以这三个按**能力**推断，且页面必须标明「按能力推断，非仓库自报」：
 *   claude-code  能用 Claude Desktop 的 JSON 配置，也能跑 CLI
 *   codex        支持 stdio 或 http 传输即可（Codex 靠 url/command 判定）
 *   gemini-cli   同 codex
 */
export const VIRTUAL_CLIENTS = ['claude-code', 'codex', 'gemini-cli'] as const;

export function clientProjects(client: string): Project[] {
  const all = projects();

  if (client === 'claude-code') {
    return all.filter((p) => (p.clients ?? []).includes('claude-desktop') || (p.clients ?? []).includes('cli'));
  }

  /**
   * codex / gemini-cli：只列真 MCP + 有可复制配置的，且两者**列表必须不同**。
   *
   * 都用「真 MCP + 有配置」会得到两份一模一样的 119 条列表，容易被 Google
   * 判重复内容只收一个。按传输方式切开：
   *   codex       全部（config.toml 同时支持 stdio 的 command 和 http 的 url）
   *   gemini-cli  只要 http/sse 远程的（它的远程字段 `httpUrl` 正是差异点）
   * 这样 gemini-cli 剩 41 条，与 codex 的 119 条明确区分。
   */
  if (client === 'codex') {
    return all.filter((p) => isTrueMcp(p) && p.install.configs.length > 0);
  }

  if (client === 'gemini-cli') {
    return all.filter(
      (p) =>
        isTrueMcp(p) &&
        p.install.configs.length > 0 &&
        (p.transport ?? []).some((t) => t === 'http' || t === 'sse')
    );
  }

  return all.filter((p) => (p.clients ?? []).includes(client));
}

/** 全部客户端（6 个真实 + 3 个虚拟），供路由与导航使用 */
/**
 * 首页客户端药丸的展示顺序。
 *
 * 原来的 allClients() 是「真实客户端按项目数降序，再追加三个虚拟客户端」，
 * 结果 Claude Code（309 个，全场最多）被排到第 7，Codex（119）排第 8 ——
 * 手机单行横滑时最该露出的两个全在屏幕外。
 *
 * 这里按真实搜索意图排：具体产品名优先（用户会搜 "cursor mcp"），
 * 泛标签 CLI 垫底（没人搜 "cli mcp server"）。
 */
const CLIENT_PRIORITY = [
  'cursor',
  'claude-code',
  'claude-desktop',
  'codex',
  'vscode',
  'windsurf',
  'cline',
  'gemini-cli',
  'cli',
];

export function allClients(): string[] {
  /**
   * 必须去重：VIRTUAL_CLIENTS 里有 claude-code / codex，
   * 而 byClient() 的 keys 也会包含它们（有项目标了这两个客户端）。
   * 之前直接 `[...keys, ...VIRTUAL]`，结果首页客户端筛选条渲染出 11 个按钮，
   * Claude Code 和 Codex 各出现两次。
   */
  const all = [...new Set([...byClient().keys(), ...VIRTUAL_CLIENTS])];
  const rank = (c: string) => {
    const i = CLIENT_PRIORITY.indexOf(c);
    return i < 0 ? CLIENT_PRIORITY.length : i;
  };
  return all.sort((a, b) => rank(a) - rank(b));
}

/**
 * 已实测索引：repo.full_name → 实测数据。
 *
 * 为什么按 full_name 而不是 slug：`data/lab/<slug>.json` 的 slug 来自探测时的
 * `--name` 参数（如 `modelcontextprotocol/server-github`），而 registry 的 slug
 * 经过 slugify 和迁移（如 `github--github-mcp-server`），两者对不上。
 *
 * **结果缓存**：这个函数在排序（rankScore）和卡片渲染里会被调用几百次，
 * 每次都 readdirSync 会让构建从 25 秒变成几分钟。构建期数据不会变，
 * 缓存到模块作用域是安全的（Astro 每个构建进程独立）。
 */
let _probedCache: Map<string, any> | null = null;

export function probedIndex(): Map<string, any> {
  if (_probedCache) return _probedCache;

  const dir = path.join(process.cwd(), 'data', 'lab');
  const map = new Map<string, any>();
  if (!fs.existsSync(dir)) {
    _probedCache = map;
    return map;
  }
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json') || file === 'linux-batch.json') continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (!j || Array.isArray(j) || typeof j !== 'object') continue;
      const key = (j.repo ?? file.replace(/\.json$/, '').replace('--', '/')).toLowerCase();
      map.set(key, j);
    } catch {}
  }
  _probedCache = map;
  return map;
}

/** 该项目是否有真机实测数据（按 repo.full_name 匹配） */
export function isProbed(p: Project): boolean {
  const idx = probedIndex();
  const key = p.repo.full_name.toLowerCase();
  const alias = REPO_ALIAS[key];
  const hit = idx.get(key) ?? (alias ? idx.get(alias) : null);
  // 只有 ok:true 才算「真机实测跑通」；失败记录（ok:false）不能当实测豁免薄页/noindex
  return hit?.ok === true;
}

/**
 * 读单个项目的实测数据；null 表示没测过。
 * 调用方要区别对待「没测」（null）和「测了但失败」（ok=false）。
 */
/**
 * 仓库改过名的情况：registry 存当前地址，实测数据存的是探测时的包名。
 *
 * `github/github-mcp-server` 是官方迁移后的仓库地址，但探测时用的包是
 * `@modelcontextprotocol/server-github`，所以 data/lab 里记的是旧名。
 * 不映射的话，这个项目的 /p/ 页面会以为自己没被实测过，
 * 标题里就少了「79 工具 / 70k token」这类实打实的搜索钩子。
 */
const REPO_ALIAS: Record<string, string> = {
  'github/github-mcp-server': 'modelcontextprotocol/server-github',
  /**
   * getsentry/toolkit 就是原来的 getsentry/sentry-mcp（仓库改名了，
   * 描述写着 "Agentic tooling for Sentry"）。lab 里记的是探测时的旧名。
   */
  'getsentry/toolkit': 'getsentry/sentry-mcp',
};

export function probeOf(p: Project): any | null {
  const idx = probedIndex();
  const key = p.repo.full_name.toLowerCase();
  const alias = REPO_ALIAS[key];
  return idx.get(key) ?? (alias ? (idx.get(alias) ?? null) : null);
}

/**
 * 项目页 lastmod：只取真实内容事件日期（入库 first_seen + 实测/复测日期），
 * 不再用 radar 每天都会刷新的 last_seen，避免重新构建或每日抓取把大批页面
 * 的 lastmod 刷成同一天。
 */
export function projectLastmod(p: Project): string | undefined {
  const dates: string[] = [];
  const add = (v: unknown) => {
    const s = typeof v === 'string' ? v.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) dates.push(s);
  };
  add(p.first_seen);
  const probe = probeOf(p);
  if (probe?.ok === true) {
    add(probe.first_probed_at);
    add(probe.probed_at);
    if (Array.isArray(probe.history)) {
      for (const h of probe.history) if (h?.ok === true) add(h.probed_at);
    }
  }
  return dates.length ? dates.sort().pop() : undefined;
}

export function byCategory(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    const list = map.get(p.category) ?? [];
    list.push(p);
    map.set(p.category, list);
  }
  return new Map([...map.entries()].sort((a, b) => b[1].length - a[1].length));
}

export function byClient(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    for (const c of p.clients) {
      const list = map.get(c) ?? [];
      list.push(p);
      map.set(c, list);
    }
  }
  return new Map([...map.entries()].sort((a, b) => b[1].length - a[1].length));
}

export function byTag(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    for (const t of p.tags) {
      const list = map.get(t) ?? [];
      list.push(p);
      map.set(t, list);
    }
  }
  return map;
}

export interface DailyFile {
  date: string;
  added: string[];
  highlights: { slug: string; reason: string }[];
}

export function dailyDates(): string[] {
  const dir = path.join(DATA, 'daily');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => f.replace('.json', ''))
    .sort()
    .reverse();
}

export function daily(date: string): DailyFile | null {
  const file = path.join(DATA, 'daily', `${date}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as DailyFile;
}

export function projectsOfDaily(date: string): Project[] {
  const d = daily(date);
  if (!d) return [];
  const all = new Map(projects().map((p) => [p.slug, p]));
  return d.added.map((s) => all.get(s)).filter(Boolean) as Project[];
}

/**
 * 同分类的其它项目，用于详情页内链（防孤岛）。
 *
 * 只按 category 匹配会错配：`pascalorg/editor`（3D 建筑建模）归在 media 下，
 * 结果推荐的同类是视频剪辑、语音识别、文档工具。改成**共同标签优先**，
 * 同分类只作为兜底，再按 star 排。
 */
export function siblings(p: Project, limit = 3): Project[] {
  const own = new Set(p.tags ?? []);
  return projects()
    .filter((x) => x.slug !== p.slug)
    .map((x) => ({
      x,
      shared: (x.tags ?? []).filter((t) => own.has(t)).length,
      sameCat: x.category === p.category ? 1 : 0,
    }))
    .filter((s) => s.shared > 0 || s.sameCat === 1)
    .sort((a, b) => b.shared - a.shared || b.sameCat - a.sameCat || b.x.metrics.stars - a.x.metrics.stars)
    .slice(0, limit)
    .map((s) => s.x);
}
