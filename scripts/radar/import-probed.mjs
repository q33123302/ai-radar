/**
 * 把 lab 里已实测但不在 registry 的 17 个项目写进 registry。
 *
 * 为什么必须做：这是「两张皮」的根源 —— /lab/ 有 27 个真机实测，
 * 但 /c/* 分类页、/for/* 客户端页、/all/ 只认 registry，
 * 结果用户点进 /c/productivity/ 找不到 excel/notion/obsidian/slack，
 * 点进 /c/data/ 找不到 postgres/sqlite/mongodb。
 *
 * 数据来源：
 *   - 仓库元数据：GitHub API（stars / license / language / pushed_at / topics）
 *   - 工具数与实测口径：data/lab/<slug>.json
 *   - 分类：手工指定（机器推断容易错，17 个看一眼就定了）
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/dsh web/ai-radar';
const REG = `${ROOT}/data/registry.json`;
const LAB = `${ROOT}/data/lab.json`;

const TOKEN = (fs.readFileSync(`${ROOT}/.env.local`, 'utf8').match(/^GITHUB_TOKEN=(.+)$/m) ?? [])[1]?.trim();
if (!TOKEN) {
  console.error('✗ 缺 GITHUB_TOKEN');
  process.exit(1);
}

/** 17 个缺口项目的分类（手工指定） */
const CATEGORY = {
  'getsentry/sentry-mcp': 'dev-tools',
  'mongodb-js/mongodb-mcp-server': 'data',
  'makenotion/notion-mcp-server': 'productivity',
  'chromedevtools/chrome-devtools-mcp': 'browser',
  'modelcontextprotocol/server-memory': 'agent',
  'modelcontextprotocol/server-git': 'dev-tools',
  'markuspfundstein/mcp-obsidian': 'productivity',
  'modelcontextprotocol/server-everything': 'dev-tools',
  'tavily-ai/tavily-mcp': 'search',
  'modelcontextprotocol/servers-time': 'productivity',
  'modelcontextprotocol/server-sequential-thinking': 'agent',
  'slack/mcp-server': 'productivity',
  'modelcontextprotocol/server-puppeteer': 'browser',
  'modelcontextprotocol/server-sqlite': 'data',
  'modelcontextprotocol/server-fetch': 'browser',
  'modelcontextprotocol/server-brave-search': 'search',
  'modelcontextprotocol/server-postgres': 'data',
};

/** 手动补的安装命令（GitHub API 拿不到） */
const COMMANDS = {
  'modelcontextprotocol/server-memory': 'npx -y @modelcontextprotocol/server-memory',
  'modelcontextprotocol/server-git': 'uvx mcp-server-git',
  'modelcontextprotocol/server-everything': 'npx -y @modelcontextprotocol/server-everything',
  'modelcontextprotocol/servers-time': 'uvx mcp-server-time',
  'modelcontextprotocol/server-sequential-thinking': 'npx -y @modelcontextprotocol/server-sequential-thinking',
  'modelcontextprotocol/server-puppeteer': 'npx -y @modelcontextprotocol/server-puppeteer',
  'modelcontextprotocol/server-sqlite': 'npx -y mcp-server-sqlite-npx /path/to/db.sqlite',
  'modelcontextprotocol/server-fetch': 'uvx mcp-server-fetch',
  'modelcontextprotocol/server-brave-search': 'npx -y @modelcontextprotocol/server-brave-search',
  'modelcontextprotocol/server-postgres': 'npx -y @modelcontextprotocol/server-postgres postgresql://localhost/db',
  'slack/mcp-server': 'npx -y @modelcontextprotocol/server-slack',
  'tavily-ai/tavily-mcp': 'npx -y tavily-mcp',
  'ChromeDevTools/chrome-devtools-mcp': 'npx -y chrome-devtools-mcp',
  'getsentry/sentry-mcp': 'npx -y @sentry/mcp-server',
  'mongodb-js/mongodb-mcp-server': 'npx -y mongodb-mcp-server',
  'makenotion/notion-mcp-server': 'npx -y @notionhq/notion-mcp-server',
  'MarkusPfundstein/mcp-obsidian': 'uvx mcp-obsidian',
};

const lab = JSON.parse(fs.readFileSync(LAB, 'utf8'));
const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
const regNames = new Set(reg.projects.map((p) => p.repo.full_name.toLowerCase()));

const missing = lab.samples
  .filter((s) => s.ok && s.exact_tokens)
  .filter((s) => !regNames.has(String(s.repo).toLowerCase()));

console.log(`要补 ${missing.length} 个项目\n`);

const gh = async (url) => {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, 'User-Agent': 'radar', Accept: 'application/vnd.github+json' },
  });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};

const slugify = (owner, repo) => `${owner}--${repo}`;

let added = 0;
for (const s of missing) {
  const [owner, repo] = String(s.repo).split('/');
  let meta;
  try {
    meta = await gh(`https://api.github.com/repos/${owner}/${repo}`);
  } catch (e) {
    console.log(`  ✗ ${s.repo}  GitHub API 失败: ${e.message}`);
    continue;
  }

  const cat = CATEGORY[s.repo.toLowerCase()] ?? CATEGORY[s.repo] ?? 'other';
  const cmd = COMMANDS[s.repo] ?? COMMANDS[s.repo.toLowerCase()] ?? '';

  const entry = {
    id: meta.id,
    slug: slugify(owner, repo),
    kind: 'mcp-server',
    repo: {
      full_name: meta.full_name,
      html_url: meta.html_url,
      homepage: meta.homepage ?? '',
      default_branch: meta.default_branch ?? 'main',
      license: meta.license?.spdx_id ?? null,
      language: meta.language ?? null,
      size_kb: meta.size ?? 0,
    },
    metrics: {
      stars: meta.stargazers_count ?? 0,
      forks: meta.forks_count ?? 0,
      open_issues: meta.open_issues_count ?? 0,
      created_at: meta.created_at,
      pushed_at: meta.pushed_at,
      archived: meta.archived ?? false,
      fork: meta.fork ?? false,
    },
    gate: {
      passed: true,
      score: 80, // 已实测的项目，质量已由探针证明
      tier: 'A',
      reasons: ['probed', 'manual-import'],
    },
    category: cat,
    tags: meta.topics ?? [],
    clients: ['claude-desktop', 'cursor', 'claude-code', 'codex', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: null, runs_local: true, network_access: true, needs_root: false },
    install: {
      commands: cmd ? [{ label: 'npx', cmd }] : [],
      configs: [],
    },
    tool_count: s.real_tool_count,
    last_seen: String(s.probed_at).slice(0, 10),
  };

  reg.projects.push(entry);
  added++;
  console.log(`  ✓ ${s.repo.padEnd(46)} → /c/${cat}/  ★${entry.metrics.stars.toLocaleString()}`);
}

// 重算 counts
const tierCount = (t) => reg.projects.filter((p) => p.gate?.tier === t).length;
reg.counts = { total: reg.projects.length, tier_a: tierCount('A'), tier_b: tierCount('B'), pending: 0 };

fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

console.log(`\n✓ 补入 ${added} 个`);
console.log(`  registry: ${reg.projects.length} 个（A ${reg.counts.tier_a} / B ${reg.counts.tier_b}）`);

const dist = {};
reg.projects.forEach((p) => {
  if (p.gate?.tier === 'C') return;
  dist[p.category] = (dist[p.category] || 0) + 1;
});
console.log('\n  分类分布:');
Object.entries(dist)
  .sort((a, b) => b[1] - a[1])
  .forEach(([k, v]) => console.log(`    ${k.padEnd(14)} ${v}`));
