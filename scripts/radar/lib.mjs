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

/** owner/Repo.Name → owner--repo-name（语言无关，四语共用） */
export function slugify(fullName) {
  return fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{3,}/g, '--')
    .replace(/^([^-]+)-([^-]+)$/, '$1--$2');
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

const CODE_BLOCK = /```(\w*)\n([\s\S]*?)```/g;

/** 从 README 抽可执行配置块与安装命令 */
export function extractConfig(readme) {
  const configs = [];
  const commands = [];
  const seenCmd = new Set();

  // 1) fenced code blocks
  let m;
  while ((m = CODE_BLOCK.exec(readme)) !== null) {
    const lang = (m[1] || '').toLowerCase();
    const body = m[2].trim();

    // mcpServers JSON（可能嵌在更大的 json 里）
    if (lang === 'json' || body.includes('"mcpServers"') || body.includes('"servers"')) {
      const snippet = body.includes('"mcpServers"')
        ? body.slice(body.indexOf('{', body.indexOf('"mcpServers"') - 200) >= 0 ? body.indexOf('{', Math.max(0, body.indexOf('"mcpServers"') - 200)) : 0)
        : null;
      const candidate = snippet ?? body;
      if (candidate.includes('"mcpServers"') || (lang === 'json' && candidate.trim().startsWith('{'))) {
        try {
          JSON.parse(candidate);
          configs.push({ client: 'generic', format: 'json', snippet: candidate });
        } catch {
          // 不合法 JSON 就不收 —— 页面给一个解析不了的配置比不给更糟
        }
      }
    }

    // 安装命令
    if (/^(bash|sh|shell|console|zsh|powershell|cmd)$/.test(lang) || /^(npx|uvx|pip|docker|claude)\b/m.test(body)) {
      for (const line of body.split('\n')) {
        const cmd = line.replace(/^\$\s*/, '').trim();
        if (/^(npx|uvx|pip3?|docker|claude mcp add|npm i|pnpm dlx|bunx)\b/.test(cmd) && !seenCmd.has(cmd)) {
          seenCmd.add(cmd);
          commands.push({ label: cmd.split(/\s+/)[0], cmd });
        }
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

export function detectSecurity(readme) {
  const needsApiKey = /\b(api[_\s-]?key|access[_\s-]?token|bearer\s+token|secret[_\s-]?key)\b/i.test(readme)
    ? true
    : /env(ironment)?\s*variable/i.test(readme) && /token|key/i.test(readme)
      ? true
      : null; // null = 未标注，页面显示「未标注」而不是「否」

  const runsLocal = /docker run|npx|uvx|pip install|npm install/i.test(readme) ? true : null;
  const networkAccess = /https?:\/\/|fetch\(|api\s+request|remote\s+server|sse\b/i.test(readme) ? true : null;
  const needsRoot = /\bsudo\b|\broot\s+(required|privilege)/i.test(readme) ? true : false;

  return { needs_api_key: needsApiKey, runs_local: runsLocal, network_access: networkAccess, needs_root: needsRoot };
}

/* ───────────────────────── 传输方式 ───────────────────────── */

export function detectTransport(readme) {
  const out = [];
  if (/stdio/i.test(readme)) out.push('stdio');
  if (/\bsse\b/i.test(readme)) out.push('sse');
  if (/streamable\s*http|http\s*transport/i.test(readme)) out.push('http');
  return out.length ? out : ['stdio'];
}

/* ───────────────────────── 分类 ───────────────────────── */

const CATEGORY_RULES = [
  ['dev-tools', /\b(git|github|gitlab|code|repo|ide|debug|lint|test|build)\b/i],
  ['browser', /\b(browser|playwright|puppeteer|scrape|crawl|selenium)\b/i],
  ['data', /\b(database|sql|postgres|mysql|sqlite|mongo|redis|vector|qdrant|neo4j)\b/i],
  ['cloud', /\b(aws|azure|gcp|kubernetes|docker|cloudflare|vercel|deploy)\b/i],
  ['productivity', /\b(notion|slack|jira|linear|calendar|gmail|email|todo|obsidian)\b/i],
  ['search', /\b(search|serp|rag|retrieval|embedding|knowledge)\b/i],
  ['media', /\b(image|video|audio|pdf|ocr|design|figma)\b/i],
  ['agent', /\b(agent|orchestrat|workflow|multi-agent|autonomous)\b/i],
];

export function detectCategory(topics, description) {
  const hay = `${(topics ?? []).join(' ')} ${description ?? ''}`;
  for (const [cat, re] of CATEGORY_RULES) if (re.test(hay)) return cat;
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
