/**
 * 第二批：monorepo 子目录形式存在的 MCP server。
 *
 * 这些在 GitHub 上没有独立 repo，`modelcontextprotocol/server-git` 之类会 404。
 * 它们全都在 `modelcontextprotocol/servers` monorepo 里，slack 那个在 servers-archived。
 *
 * 做法：
 *   - full_name 保留包名（slug 和 lab.json 匹配都靠它）
 *   - html_url 指向 monorepo 子目录（走 repo-url.ts 的映射）
 *   - id 用 slug 的稳定 hash（GitHub 没有真 id，但 registry 只要求 id 唯一）
 *   - stars / license 借用父仓库（单看子目录没有独立星数）
 */

import fs from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = 'D:/dsh web/ai-radar';
const REG = `${ROOT}/data/registry.json`;
const TOKEN = (fs.readFileSync(`${ROOT}/.env.local`, 'utf8').match(/^GITHUB_TOKEN=(.+)$/m) ?? [])[1]?.trim();

const SERVERS = 'https://github.com/modelcontextprotocol/servers/tree/main/src';
const ARCHIVED = 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src';

/**
 * 12 个待补项目：包名 → { subdir, parent repo, category, command, note }
 * parent 决定 stars/license 来源；subdir 决定 html_url。
 */
const ENTRIES = {
  'modelcontextprotocol/server-github': {
    parent: 'github/github-mcp-server',
    url: 'https://github.com/github/github-mcp-server',
    category: 'dev-tools',
    command: 'npx -y @modelcontextprotocol/server-github',
  },
  'modelcontextprotocol/server-memory': { subdir: 'memory', parent: 'modelcontextprotocol/servers', category: 'agent', command: 'npx -y @modelcontextprotocol/server-memory' },
  'modelcontextprotocol/server-git': { subdir: 'git', parent: 'modelcontextprotocol/servers', category: 'dev-tools', command: 'uvx mcp-server-git' },
  'modelcontextprotocol/server-everything': { subdir: 'everything', parent: 'modelcontextprotocol/servers', category: 'dev-tools', command: 'npx -y @modelcontextprotocol/server-everything' },
  'modelcontextprotocol/servers-time': { subdir: 'time', parent: 'modelcontextprotocol/servers', category: 'productivity', command: 'uvx mcp-server-time' },
  'modelcontextprotocol/server-sequential-thinking': { subdir: 'sequentialthinking', parent: 'modelcontextprotocol/servers', category: 'agent', command: 'npx -y @modelcontextprotocol/server-sequential-thinking' },
  'modelcontextprotocol/server-puppeteer': { subdir: 'puppeteer', parent: 'modelcontextprotocol/servers', category: 'browser', command: 'npx -y @modelcontextprotocol/server-puppeteer', archived: true },
  'modelcontextprotocol/server-sqlite': { subdir: 'sqlite', parent: 'modelcontextprotocol/servers', category: 'data', command: 'npx -y mcp-server-sqlite-npx /path/to/db.sqlite', archived: true },
  'modelcontextprotocol/server-fetch': { subdir: 'fetch', parent: 'modelcontextprotocol/servers', category: 'browser', command: 'uvx mcp-server-fetch' },
  'modelcontextprotocol/server-brave-search': { subdir: 'brave-search', parent: 'modelcontextprotocol/servers', category: 'search', command: 'npx -y @modelcontextprotocol/server-brave-search', archived: true },
  'modelcontextprotocol/server-postgres': { subdir: 'postgres', parent: 'modelcontextprotocol/servers', category: 'data', command: 'npx -y @modelcontextprotocol/server-postgres postgresql://localhost/db', archived: true },
  'slack/mcp-server': { subdir: 'slack', parent: 'modelcontextprotocol/servers', category: 'productivity', command: 'npx -y @modelcontextprotocol/server-slack', archived: true },
};

if (!TOKEN) {
  console.error('✗ 缺 GITHUB_TOKEN');
  process.exit(1);
}

const gh = async (url) => {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, 'User-Agent': 'radar', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
};

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
const lab = JSON.parse(fs.readFileSync(`${ROOT}/data/lab.json`, 'utf8'));
const existing = new Set(reg.projects.map((p) => p.repo.full_name.toLowerCase()));

// 父仓库元数据（复用，避免重复请求）
const parentCache = new Map();
const getParent = async (name) => {
  if (parentCache.has(name)) return parentCache.get(name);
  const m = await gh(`https://api.github.com/repos/${name}`);
  parentCache.set(name, m);
  return m;
};

function stableId(slug) {
  // GitHub 没有这些子目录的独立 id，用 slug 前 9 位 hex 当稳定 id
  const h = createHash('sha1').update(slug).digest('hex').slice(0, 9);
  return parseInt(h, 16);
}

let added = 0;
for (const [pkg, cfg] of Object.entries(ENTRIES)) {
  if (existing.has(pkg.toLowerCase())) {
    console.log(`  ○ ${pkg} 已在 registry`);
    continue;
  }

  const sample = lab.samples.find((s) => String(s.repo).toLowerCase() === pkg.toLowerCase() && s.ok && s.exact_tokens);
  if (!sample) {
    console.log(`  ✗ ${pkg} 在 lab 里没有实测数据`);
    continue;
  }

  let parent;
  try {
    parent = await getParent(cfg.parent);
  } catch (e) {
    console.log(`  ✗ ${pkg}  父仓库 ${cfg.parent} 拉取失败: ${e.message}`);
    continue;
  }

  const [owner, repo] = pkg.split('/');
  const slug = `${owner}--${repo}`;
  const htmlUrl = cfg.url ?? `${cfg.archived ? ARCHIVED : SERVERS}/${cfg.subdir}`;

  const entry = {
    id: stableId(slug),
    slug,
    kind: 'mcp-server',
    repo: {
      full_name: pkg,
      html_url: htmlUrl,
      homepage: '',
      default_branch: parent.default_branch ?? 'main',
      license: parent.license?.spdx_id ?? null,
      language: parent.language ?? null,
      size_kb: 0,
    },
    metrics: {
      stars: parent.stargazers_count ?? 0,
      forks: parent.forks_count ?? 0,
      open_issues: parent.open_issues_count ?? 0,
      created_at: parent.created_at,
      pushed_at: parent.pushed_at,
      archived: parent.archived ?? false,
      fork: false,
    },
    gate: { passed: true, score: 80, tier: 'A', reasons: ['probed', 'manual-import', 'monorepo-subdir'] },
    category: cfg.category,
    tags: ['mcp', 'mcp-server', 'model-context-protocol'],
    clients: ['claude-desktop', 'cursor', 'claude-code', 'codex', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: null, runs_local: true, network_access: true, needs_root: false },
    install: { commands: [{ label: 'npx', cmd: cfg.command }], configs: [] },
    tool_count: sample.real_tool_count,
    last_seen: String(sample.probed_at).slice(0, 10),
  };

  reg.projects.push(entry);
  added++;
  console.log(`  ✓ ${pkg.padEnd(48)} → /c/${cfg.category}/  ★${entry.metrics.stars.toLocaleString()}  ${htmlUrl.replace('https://github.com/', '').slice(0, 50)}`);
}

const tierCount = (t) => reg.projects.filter((p) => p.gate?.tier === t).length;
reg.counts = { total: reg.projects.length, tier_a: tierCount('A'), tier_b: tierCount('B'), pending: 0 };
fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

console.log(`\n✓ 补入 ${added} 个 · registry 现在 ${reg.projects.length} 个（A ${reg.counts.tier_a} / B ${reg.counts.tier_b}）`);
