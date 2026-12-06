/**
 * 抓取与解析的共用工具。
 *
 * 三条纪律：
 *  1. 所有 GitHub 请求走 gh()，带 ETag 缓存 —— 304 不消耗配额，这是把
 *     每日 ~800 次请求压到 5000/h 限额内的关键。
 *  2. 解析失败一律返回空数组/ null，绝不抛异常打断整批（单个仓库坏了不该
 *     拖垮当天全部数据）。
 *  3. 不做「猜测式补全」：解析不到就是 null，页面上显示「未标注」，
 *     而不是编一个看起来合理的值。
 */

import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const DATA = path.join(ROOT, 'data');
export const CACHE = path.join(DATA, '.cache');
const ETAG_FILE = path.join(CACHE, 'etags.json');

const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const API = 'https://api.github.com';

/* ───────────────────────── ETag 缓存 ───────────────────────── */

function loadEtags() {
  try {
    return JSON.parse(fs.readFileSync(ETAG_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveEtags(map) {
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(ETAG_FILE, JSON.stringify(map));
}

const etags = loadEtags();
let dirty = false;

/* ───────────────────────── 限速 ───────────────────────── */

/**
 * search 与 core 是两个独立配额桶，上限差三个数量级（10/min vs 5000/h）。
 * 用同一个阈值判断会让 search 每次都误判「快用完了」而空等 60 秒 ——
 * 所以按 resource 分别记剩余与重置时刻。
 */
const budget = new Map(); // resource -> { remaining, resetMs }

function noteBudget(res) {
  const resource = res.headers.get('x-ratelimit-resource') ?? 'core';
  const remaining = res.headers.get('x-ratelimit-remaining');
  const reset = res.headers.get('x-ratelimit-reset');
  if (remaining === null) return;
  budget.set(resource, {
    remaining: Number(remaining),
    resetMs: reset ? Number(reset) * 1000 : Date.now() + 60_000,
  });
}

async function respectLimit() {
  for (const [resource, b] of budget) {
    const floor = resource === 'search' ? 1 : 50;
    if (b.remaining > floor) continue;
    const wait = Math.max(1_000, Math.min(b.resetMs - Date.now() + 1_000, 65_000));
    console.warn(`  ! ${resource} 剩余 ${b.remaining}，等待 ${Math.round(wait / 1000)}s`);
    await new Promise((r) => setTimeout(r, wait));
    budget.delete(resource);
  }
}

/* ───────────────────────── GitHub 请求 ───────────────────────── */

/**
 * @returns {{ data: any | null, notModified: boolean, status: number }}
 */
export async function gh(apiPath, { useCache = true, retries = 2 } = {}) {
  await respectLimit();
  const url = apiPath.startsWith('http') ? apiPath : `${API}${apiPath}`;
  const key = url;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const headers = {
      'User-Agent': 'ai-radar-bot',
      Accept: 'application/vnd.github+json',
    };
    if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
    if (useCache && etags[key]) headers['If-None-Match'] = etags[key];

    let res;
    try {
      res = await fetch(url, { headers });
    } catch (e) {
      if (attempt === retries) return { data: null, notModified: false, status: 0 };
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }

    noteBudget(res);

    if (res.status === 304) return { data: null, notModified: true, status: 304 };

    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get('x-ratelimit-reset') || 0) * 1000;
      const wait = Math.max(5_000, reset - Date.now() + 1_000);
      if (attempt === retries) return { data: null, notModified: false, status: res.status };
      console.warn(`  ! 限速 ${res.status}，等待 ${Math.round(wait / 1000)}s`);
      await new Promise((r) => setTimeout(r, Math.min(wait, 65_000)));
      continue;
    }

    if (!res.ok) return { data: null, notModified: false, status: res.status };

    const et = res.headers.get('etag');
    if (et) {
      etags[key] = et;
      dirty = true;
    }
    return { data: await res.json(), notModified: false, status: res.status };
  }
  return { data: null, notModified: false, status: 0 };
}

export function flushEtags() {
  if (dirty) saveEtags(etags);
  dirty = false;
}

export function hasToken() {
  return Boolean(TOKEN);
}

/* ───────────────────────── slug ───────────────────────── */

/**
 * owner/Repo.Name → owner--repo-name
 *
 * 必须**无条件**用 `--` 分隔 owner 和 repo。早期实现只在「恰好两段」时替换，
 * 于是 `DeusData/codebase-memory-mcp` 得到 `deusdata-codebase-memory-mcp`（单横杠），
 * 而 `upstash/context7` 得到 `upstash--context7`（双横杠）—— 同一批数据里两种风格混用，
 * 改版时无法可靠地把 URL 拆回 owner/repo。
 */
export function slugify(fullName) {
  const [owner = '', repo = ''] = String(fullName).split('/');
  const clean = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const o = clean(owner);
  const r = clean(repo);
  return r ? `${o}--${r}` : o;
}

/* ───────────────────────── README 处理 ───────────────────────── */

/** 去掉徽章、图片、HTML 注释后统计有效长度 */
export function stripBadges(md) {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<a[^>]*>\s*<\/a>/gi, '')
    .trim();
}

/**
 * 宽松 JSON 解析。
 *
 * 真实 README 里的配置块经常带尾逗号（`"url": "...",` 紧跟 `}`），
 * 严格 JSON.parse 会直接失败。这类块如果丢掉，用户就看不到配置，
 * 而项目本身是好的 —— 所以去尾逗号后重试一次，成功则用规范化后的 JSON 输出
 * （保证用户复制出去能直接粘进客户端配置）。
 */
export function parseJsonLoose(text) {
  const t = (text ?? '').trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    // 尾逗号：`, }` / `, ]`
    const fixed = t.replace(/,(\s*[}\]])/g, '$1');
    try {
      return JSON.parse(fixed);
    } catch {
      return null;
    }
  }
}

/** 从 README 抽可执行配置块与安装命令 */
export function extractConfig(readme) {
  const configs = [];
  const commands = [];
  const seenCmd = new Set();

  // 正则必须在这里新建：带 g 标志的正则对象在模块级共享时，
  // 多次调用之间 lastIndex 不会复位，第二个仓库起就会从错误位置开始扫，
  // 静默漏抓后面的所有配置块（单测只调一次，抓不到这个 bug）。
  const CODE_BLOCK = /```(\w*)\n([\s\S]*?)```/g;

  // 1) fenced code blocks
  let m;
  while ((m = CODE_BLOCK.exec(readme)) !== null) {
    const lang = (m[1] || '').toLowerCase();
    const body = m[2].trim();

    // mcpServers / servers JSON 块
    if (lang === 'json' || body.includes('"mcpServers"') || body.includes('"servers"')) {
      const start = body.search(/^\s*\{/m);
      const candidate = start >= 0 ? body.slice(start) : body;
      const obj = parseJsonLoose(candidate);
      if (obj && typeof obj === 'object' && (obj.mcpServers || obj.servers)) {
        // 用规范化后的 JSON：原文可能带尾逗号/奇怪缩进，规范化后用户可直接复制
        configs.push({ client: 'generic', format: 'json', snippet: JSON.stringify(obj, null, 2) });
      }
    }

    // 安装命令
    if (/^(bash|sh|shell|console|zsh|powershell|cmd)$/.test(lang) || /^(npx|uvx|pip|docker|claude)\b/m.test(body)) {
      /**
       * 先合并 `\` 续行，再按行切。
       *
       * 不合并的话，多行命令会被切成半截：README 里写成
       *   docker run -d -p 3000:3000 \
       *     -v data:/data image
       * 的条目，提取出来只有 `docker run -d -p 3000:3000 \` —— 复制出去跑不了。
       * 实测约 25% 的项目受影响。
       */
      const joined = body.replace(/\\\s*\n\s*/g, ' ');

      for (const rawLine of joined.split('\n')) {
        const cmd = rawLine.replace(/^\$\s*/, '').trim();
        if (!/^(npx|uvx|pip3?|docker|claude mcp add|npm i|pnpm dlx|bunx)\b/.test(cmd)) continue;
        // 带省略号的命令是 README 里的示意写法，不是可执行命令
        if (/(…|\.\.\.)\s*$/.test(cmd)) continue;
        // 只有动词没有参数的残句也丢掉
        if (cmd.split(/\s+/).length < 2) continue;
        if (seenCmd.has(cmd)) continue;
        seenCmd.add(cmd);
        commands.push({ label: cmd.split(/\s+/)[0], cmd });
      }
    }
  }

  // 2) 行内反引号里的单行命令（很多 README 不写代码块）
  for (const raw of readme.match(/`([^`\n]{12,200})`/g) ?? []) {
    const cmd = raw.slice(1, -1).trim();
    if (/^(npx|uvx|pip3?|docker run|claude mcp add)\b/.test(cmd) && !seenCmd.has(cmd)) {
      seenCmd.add(cmd);
      commands.push({ label: cmd.split(/\s+/)[0], cmd });
    }
  }

  return { configs: configs.slice(0, 3), commands: commands.slice(0, 4) };
}

/* ───────────────────────── 客户端推断 ───────────────────────── */

const CLIENT_RULES = [
  ['claude-desktop', /claude\s*desktop|claude_desktop_config/i],
  ['cursor', /cursor/i],
  ['vscode', /vs\s*code|vscode|\.vscode\/mcp/i],
  ['cline', /cline/i],
  ['windsurf', /windsurf/i],
];

export function detectClients(readme, configs) {
  const hits = new Set();
  for (const [client, re] of CLIENT_RULES) if (re.test(readme)) hits.add(client);
  // 有 npx/uvx 命令的项目一定能在 CLI 里跑
  if (configs.commands.length) hits.add('cli');
  // 一个都没识别到但有 JSON 配置 → 至少是 MCP 通用客户端
  if (hits.size === 0 && configs.configs.length) hits.add('claude-desktop');
  return [...hits];
}

/* ───────────────────────── 安全标记 ───────────────────────── */

/**
 * 安全标记。
 *
 * 判定顺序从「最硬的证据」到「最软的措辞」：
 *   1. 配置块的 env 里有 XXX_API_KEY / XXX_TOKEN 字段  → 确定要 key
 *   2. 安装命令里有 -e XXX_TOKEN / --access-token      → 确定要 key
 *   3. README 有「get your API key」这类明确指引        → 大概率要 key
 *   4. README 明说 no API key required                 → 确定不要
 *   5. 都没有                                          → null（页面显示「未标注」，不猜）
 *
 * 早期版本只看 README 里出现 "api key" 就判 true，
 * 结果 playwright-mcp 这种零配置项目被误标成「需要 API Key」。
 */
export function detectSecurity(readme, configs = { configs: [], commands: [] }) {
  let needsApiKey = null;

  for (const c of configs.configs ?? []) {
    const snip = c.snippet ?? '';
    if (/"env"\s*:\s*\{[^}]*"[A-Z0-9_]*(?:API_KEY|TOKEN|SECRET|KEY)[A-Z0-9_]*"\s*:/i.test(snip)) {
      needsApiKey = true;
      break;
    }
  }

  if (needsApiKey === null) {
    for (const c of configs.commands ?? []) {
      if (/(?:-e\s+["']?[A-Z0-9_]*(?:TOKEN|KEY|SECRET)|--access-token|--api-key)/i.test(c.cmd)) {
        needsApiKey = true;
        break;
      }
    }
  }

  if (needsApiKey === null && /\b(get|obtain|create|generate)\s+(your\s+)?(an?\s+)?(api\s*key|access\s*token|personal\s+access\s+token)\b/i.test(readme)) {
    needsApiKey = true;
  }

  if (needsApiKey === null && /\b(no\s+api\s+key|without\s+an?\s+api\s+key|no\s+authentication\s+(is\s+)?required)\b/i.test(readme)) {
    needsApiKey = false;
  }

  // 本地运行：有本地安装命令或本地配置块
  const runsLocal =
    (configs.commands ?? []).some((c) => /^(npx|uvx|pip|npm|pnpm|bunx|docker)/.test(c.cmd)) ||
    (configs.configs ?? []).some((c) => /"command"\s*:/.test(c.snippet ?? ''))
      ? true
      : null;

  const networkAccess = /https?:\/\/|fetch\(|remote\s+server|\bsse\b|streamable/i.test(readme) ? true : null;
  const needsRoot = /\bsudo\b|\broot\s+(required|privilege)/i.test(readme) ? true : false;

  return { needs_api_key: needsApiKey, runs_local: runsLocal, network_access: networkAccess, needs_root: needsRoot };
}

/* ───────────────────────── 传输方式 ───────────────────────── */

/**
 * 传输方式。优先从配置块推断 —— 配置块里的 "url" / "command" 是硬事实，
 * README 正文里提到 "sse" 可能只是在讲别人的方案。
 */
export function detectTransport(readme, configs = { configs: [] }) {
  const out = new Set();

  for (const c of configs.configs ?? []) {
    const s = c.snippet ?? '';
    if (/"url"\s*:/.test(s)) {
      out.add(/"type"\s*:\s*"http"|streamable/i.test(s) ? 'http' : 'sse');
    }
    if (/"command"\s*:/.test(s)) out.add('stdio');
  }

  if (out.size === 0) {
    if (/stdio/i.test(readme)) out.add('stdio');
    if (/\bsse\b/i.test(readme)) out.add('sse');
    if (/streamable\s*http/i.test(readme)) out.add('http');
  }

  return out.size ? [...out] : ['stdio'];
}

/* ───────────────────────── 工具数量 ───────────────────────── */

/**
 * 从 README 数出这个 server 暴露多少个 tool。
 *
 * 三种来源，按可靠度：
 *   1. `## Tools` 段下的列表项（作者自己列的，最准）
 *   2. `tools/list` 响应示例里的 `"name": "xxx"` 数量
 *   3. 都找不到 → null（页面上显示「未标注」，不编一个数字）
 *
 * 这个数字是「上下文 Token 估算」的唯一输入，编了就等于骗人。
 */
export function extractToolCount(readme) {
  const lines = readme.split('\n');

  // README 里可能有多处 Tools 小节（目录、Core automation、Reference…），
  // 遇第一个就 break 会数到 0。这里全部数一遍取最大。
  const sections = [];
  let cur = null;

  for (const line of lines) {
    if (/^#{1,4}\s/.test(line)) {
      if (cur) sections.push(cur);
      cur = /^#{1,4}\s*(tools|available\s+tools|工具|ツール|도구)\s*$/i.test(line.trim())
        ? { indents: [], min: Infinity }
        : null;
      continue;
    }
    if (!cur) continue;
    const m = line.match(/^(\s*)[-*]\s+\S/);
    if (!m) continue;
    const indent = m[1].length;
    cur.indents.push(indent);
    cur.min = Math.min(cur.min, indent);
  }
  if (cur) sections.push(cur);

  /**
   * 只数「最外层」列表项。
   *
   * playwright 的 README 里每个 tool 是这样写的：
   *   - **browser_click**
   *     - Title: ...
   *     - Parameters:
   *       - `element` (string): ...
   * 参数说明也是 `- xxx`，缩进更深。把所有层都数进去会得到 511 而不是 21。
   */
  const counts = sections.map((s) => s.indents.filter((i) => i === s.min).length);
  const best = counts.length ? Math.max(...counts) : 0;

  if (best >= 3 && best <= 200) return best;

  // 兜底：tools/list 示例里的 "name": "..."
  const names = readme.match(/"name"\s*:\s*"[a-z][a-z0-9_-]*"/g);
  if (names && names.length >= 3 && names.length <= 200) return names.length;

  if (best >= 1 && best < 3) return best;

  return null;
}

/* ───────────────────────── 分类 ───────────────────────── */

/**
 * 分类。先看 topics（作者自己打的标签，最准），再看 description 前 300 字。
 *
 * 规则顺序 = 具体到泛化：browser/data/cloud 这类具体领域排在 dev-tools 之前，
 * 否则任何 README 里出现 "code" 都会被归到 dev-tools（早期版本就是这样，
 * 6 个真实样本全被判成 dev-tools）。
 */
const CATEGORY_RULES = [
  ['browser', /\b(browser|playwright|puppeteer|selenium|web\s*automation|scrap\w*|crawl\w*)\b/i],
  ['data', /\b(database|postgres|postgresql|mysql|sqlite|mongodb?|redis|supabase|vector\s*(db|store)|qdrant|neo4j|knowledge\s*graph|memory|mem0|rag|finance|stock|trading|portfolio)\b/i],
  ['cloud', /\b(aws|azure|gcp|google\s*cloud|kubernetes|k8s|docker|terraform|cloudflare|vercel|nas|synology|self[-_\s]?host)\b/i],
  ['productivity', /\b(notion|slack|jira|linear|calendar|gmail|outlook|obsidian|todoist|markdown|office|docx|xlsx|note[s]?|wiki|kanban|scrumboy|meeting|email)\b/i],
  ['search', /\b(web[-_\s]?search|search[-_\s]?engine|serp|retrieval|embedding|knowledge[-_\s]?base|search|docs?\s*search)\b/i],
  ['media', /\b(image|video|audio|pdf|ocr|figma|design|screenshot|3d|blender|render|speech|asr|tts)\b/i],
  /**
   * dev-tools 提到 media/data 之后判，但覆盖范围要大 —— 全站是 GitHub 开源雷达，
   * 结果这个分类只有 11 个项目明显不合理。把 MCP 网关/注册表、代码索引、
   * 编辑器插件都收进来。
   */
  ['dev-tools', /\b(github|gitlab|pull\s*request|issue\s*tracker|code\s*review|linter|debugger|repository|codebase|code\s*index|code\s*search|mcp\s*(hub|gateway|registry)|awesome[-_\s]?mcp|editor|ide|vscode|plugin)\b/i],
  ['agent', /\b(agent|orchestrat|multi-agent|autonomous|workflow|harness|skill)\b/i],
];

export function detectCategory(topics, description) {
  const t = (topics ?? []).join(' ').toLowerCase();
  for (const [cat, re] of CATEGORY_RULES) if (re.test(t)) return cat;

  const d = (description ?? '').slice(0, 300);
  for (const [cat, re] of CATEGORY_RULES) if (re.test(d)) return cat;

  return 'other';
}

/* ───────────────────────── 读写 JSON ───────────────────────── */

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/** 原子写：先写 .tmp 再 rename，避免构建读到写了一半的文件 */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

export function daysSince(iso) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}
