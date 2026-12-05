#!/usr/bin/env node
/**
 * 种子数据 —— 只为让 `npm run build` 有东西可渲染，用来验证四语路由、
 * hreflang、sitemap 分层与详情页八块结构。
 *
 * 项目与安装命令都来自各仓库的公开文档（真实可用），
 * 但 star 数与时间戳是编写时的快照值。跑一次真实流水线（npm run radar）
 * 后 registry.json 会被真实数据整体覆盖。
 *
 *   node scripts/radar/seed.mjs
 *
 * 幂等：registry.json 已有数据时直接退出。
 */

import path from 'node:path';
import { readJson, writeJson, DATA } from './lib.mjs';

const REGISTRY = path.join(DATA, 'registry.json');
const I18N_DIR = path.join(DATA, 'i18n');
const DAILY_DIR = path.join(DATA, 'daily');

const today = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();

/** 六条种子：真实仓库 + 官方文档里的真实安装命令。 */
const SEEDS = [
  {
    id: 902100001,
    full_name: 'modelcontextprotocol/servers',
    kind: 'mcp-server',
    html_url: 'https://github.com/modelcontextprotocol/servers',
    license: 'MIT',
    language: 'TypeScript',
    stars: 62000,
    forks: 5800,
    open_issues: 320,
    created_at: '2024-11-19T00:00:00Z',
    pushed_at: '2026-12-04T18:22:00Z',
    description: 'Reference implementations for the Model Context Protocol, including filesystem, git and fetch servers.',
    topics: ['mcp', 'mcp-server', 'model-context-protocol', 'filesystem'],
    category: 'dev-tools',
    tier: 'A',
    score: 95,
    commands: [
      { label: 'npx', cmd: 'npx -y @modelcontextprotocol/server-filesystem /path/to/dir' },
      { label: 'docker', cmd: 'docker run -i --rm mcp/filesystem /path/to/dir' },
    ],
    configs: [
      {
        client: 'claude-desktop',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/dir"]\n    }\n  }\n}',
      },
    ],
    clients: ['claude-desktop', 'cursor', 'vscode', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: false, runs_local: true, network_access: false, needs_root: false },
    zh: {
      one_liner: '官方参考实现，让 AI 通过标准协议读写本地文件、跑 Git 命令、抓网页。',
      problem: '模型本身碰不到你的磁盘和仓库，得靠一个本地进程把文件读写暴露成工具。',
      features: ['文件读写与目录遍历', 'Git 操作', '网页抓取'],
    },
  },
  {
    id: 902100002,
    full_name: 'microsoft/playwright-mcp',
    kind: 'mcp-server',
    html_url: 'https://github.com/microsoft/playwright-mcp',
    license: 'Apache-2.0',
    language: 'TypeScript',
    stars: 18400,
    forks: 1200,
    open_issues: 96,
    created_at: '2025-03-21T00:00:00Z',
    pushed_at: '2026-12-05T09:10:00Z',
    description: 'Playwright MCP server: give LLMs a real browser through accessibility snapshots instead of screenshots.',
    topics: ['mcp', 'playwright', 'browser-automation', 'llm'],
    category: 'browser',
    tier: 'A',
    score: 92,
    commands: [{ label: 'npx', cmd: 'npx @playwright/mcp@latest' }],
    configs: [
      {
        client: 'claude-desktop',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "playwright": {\n      "command": "npx",\n      "args": ["@playwright/mcp@latest"]\n    }\n  }\n}',
      },
    ],
    clients: ['claude-desktop', 'cursor', 'vscode', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: false, runs_local: true, network_access: true, needs_root: false },
    zh: {
      one_liner: '把真实浏览器交给模型，用无障碍树而不是截图来理解和操作页面。',
      problem: '纯截图方案既慢又容易被反爬挡住，模型还需要像素级推理才能点对按钮。',
      features: ['真实 Chromium 操作', '无障碍树快照', '表单与导航'],
    },
  },
  {
    id: 902100003,
    full_name: 'upstash/context7',
    kind: 'mcp-server',
    html_url: 'https://github.com/upstash/context7',
    license: 'MIT',
    language: 'TypeScript',
    stars: 38000,
    forks: 1900,
    open_issues: 140,
    created_at: '2025-03-01T00:00:00Z',
    pushed_at: '2026-12-05T06:40:00Z',
    description: 'Up-to-date code documentation for LLMs and AI code editors, injected straight into the prompt.',
    topics: ['mcp', 'documentation', 'llm', 'cursor'],
    category: 'search',
    tier: 'A',
    score: 90,
    commands: [{ label: 'npx', cmd: 'npx -y @upstash/context7-mcp' }],
    configs: [
      {
        client: 'cursor',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "context7": {\n      "command": "npx",\n      "args": ["-y", "@upstash/context7-mcp"]\n    }\n  }\n}',
      },
    ],
    clients: ['cursor', 'claude-desktop', 'vscode', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: false, runs_local: true, network_access: true, needs_root: false },
    zh: {
      one_liner: '按库名和版本拉取最新文档，直接塞进上下文，避免模型用过时的 API 写法。',
      problem: '模型训练数据停在某个时间点，写新版库的代码时经常调用已经不存在的函数。',
      features: ['按版本取文档', '自动注入上下文', '支持主流库'],
    },
  },
  {
    id: 902100004,
    full_name: 'github/github-mcp-server',
    kind: 'mcp-server',
    html_url: 'https://github.com/github/github-mcp-server',
    license: 'MIT',
    language: 'Go',
    stars: 22600,
    forks: 2100,
    open_issues: 180,
    created_at: '2025-02-14T00:00:00Z',
    pushed_at: '2026-12-05T11:05:00Z',
    description: 'GitHub official MCP server: repositories, issues, pull requests and code search for AI tools.',
    topics: ['mcp', 'github', 'devtools', 'go'],
    category: 'dev-tools',
    tier: 'A',
    score: 88,
    commands: [
      {
        label: 'docker',
        cmd: 'docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server',
      },
    ],
    configs: [
      {
        client: 'claude-desktop',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "github": {\n      "command": "docker",\n      "args": ["run", "-i", "--rm", "-e", "GITHUB_PERSONAL_ACCESS_TOKEN", "ghcr.io/github/github-mcp-server"],\n      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "<your-token>" }\n    }\n  }\n}',
      },
    ],
    clients: ['claude-desktop', 'vscode', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: true, runs_local: true, network_access: true, needs_root: false },
    zh: {
      one_liner: 'GitHub 官方 MCP，让模型直接读仓库、查 issue、提 PR、搜代码。',
      problem: '没有它，模型只能靠你复制粘贴代码和报错，来回切换窗口。',
      features: ['仓库与文件读取', 'issue 与 PR 操作', '代码搜索'],
    },
  },
  {
    id: 902100005,
    full_name: 'supabase-community/supabase-mcp',
    kind: 'mcp-server',
    html_url: 'https://github.com/supabase-community/supabase-mcp',
    license: 'Apache-2.0',
    language: 'TypeScript',
    stars: 2600,
    forks: 210,
    open_issues: 44,
    created_at: '2025-04-08T00:00:00Z',
    pushed_at: '2026-12-04T22:15:00Z',
    description: 'Connect Supabase projects to AI assistants: run SQL, manage tables, inspect logs.',
    topics: ['mcp', 'supabase', 'database', 'postgres'],
    category: 'data',
    tier: 'B',
    score: 64,
    commands: [{ label: 'npx', cmd: 'npx -y @supabase/mcp-server-supabase@latest --access-token=<token>' }],
    configs: [
      {
        client: 'cursor',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "supabase": {\n      "command": "npx",\n      "args": ["-y", "@supabase/mcp-server-supabase@latest", "--access-token=<token>"]\n    }\n  }\n}',
      },
    ],
    clients: ['cursor', 'claude-desktop', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: true, runs_local: true, network_access: true, needs_root: false },
    zh: {
      one_liner: '把 Supabase 项目接进 AI，直接跑 SQL、看表结构、查日志。',
      problem: '改表结构要来回切控制台，模型看不到真实 schema 就容易写出错的查询。',
      features: ['执行 SQL', '表结构管理', '日志查看'],
    },
  },
  {
    id: 902100006,
    full_name: 'exa-labs/exa-mcp-server',
    kind: 'mcp-server',
    html_url: 'https://github.com/exa-labs/exa-mcp-server',
    license: 'MIT',
    language: 'TypeScript',
    stars: 2900,
    forks: 240,
    open_issues: 38,
    created_at: '2025-03-27T00:00:00Z',
    pushed_at: '2026-12-03T16:30:00Z',
    description: 'Exa MCP server for AI assistants: neural web search and page crawling as tools.',
    topics: ['mcp', 'search', 'web-search', 'exa'],
    category: 'search',
    tier: 'B',
    score: 61,
    commands: [{ label: 'npx', cmd: 'npx -y exa-mcp-server' }],
    configs: [
      {
        client: 'claude-desktop',
        format: 'json',
        snippet:
          '{\n  "mcpServers": {\n    "exa": {\n      "command": "npx",\n      "args": ["-y", "exa-mcp-server"],\n      "env": { "EXA_API_KEY": "<your-key>" }\n    }\n  }\n}',
      },
    ],
    clients: ['claude-desktop', 'cursor', 'cli'],
    transport: ['stdio'],
    security: { needs_api_key: true, runs_local: true, network_access: true, needs_root: false },
    zh: {
      one_liner: '给模型装上语义网页搜索与整页抓取，用来查最新资料。',
      problem: '模型的知识有截止日期，回答时效性问题只能靠你手动搜了再贴给它。',
      features: ['语义搜索', '整页抓取', '结果摘要'],
    },
  },
];

/**
 * 种子里的 tool 数。真实值是 enrich 从 README 的 `## Tools` 段数出来的，
 * 这里给的是公开文档里的近似值，只为让组合生成器有东西可算。
 */
const TOOL_COUNTS = {
  'modelcontextprotocol/servers': 7,
  'microsoft/playwright-mcp': 21,
  'upstash/context7': 2,
  'github/github-mcp-server': 40,
  'supabase-community/supabase-mcp': 20,
  'exa-labs/exa-mcp-server': 5,
};

function slugify(fullName) {
  const [owner, name] = fullName.split('/');
  return `${owner.toLowerCase().replace(/[^a-z0-9]+/g, '-')}--${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

(async () => {
  const prev = readJson(REGISTRY, { counts: { total: 0 }, projects: [] });
  if ((prev.counts?.total ?? 0) > 0) {
    console.log('registry.json 已有数据，跳过 seed。要重置请清空 data/registry.json。');
    return;
  }

  const projects = SEEDS.map((s) => ({
    id: s.id,
    slug: slugify(s.full_name),
    kind: s.kind,
    repo: {
      full_name: s.full_name,
      html_url: s.html_url,
      homepage: '',
      default_branch: 'main',
      license: s.license,
      language: s.language,
      size_kb: 0,
    },
    metrics: {
      stars: s.stars,
      forks: s.forks,
      open_issues: s.open_issues,
      created_at: s.created_at,
      pushed_at: s.pushed_at,
      archived: false,
      fork: false,
    },
    gate: { passed: true, score: s.score, tier: s.tier, reasons: ['readme', 'active', 'substance', 'config'] },
    category: s.category,
    tags: s.topics.slice(0, 8),
    clients: s.clients,
    transport: s.transport,
    security: s.security,
    install: { commands: s.commands, configs: s.configs },
    tool_count: TOOL_COUNTS[s.full_name] ?? null,
    i18n_status: { zh: 'ok' },
    first_seen: today,
    last_seen: today,
  }));

  const counts = {
    total: projects.length,
    tier_a: projects.filter((p) => p.gate.tier === 'A').length,
    tier_b: projects.filter((p) => p.gate.tier === 'B').length,
    pending: 0,
  };

  writeJson(REGISTRY, { schema: 1, generated_at: now, counts, projects });

  // 只生成中文摘要 —— 正好用来验证「缺某语摘要 → 该语 noindex」这条规则：
  // /en/ /ja/ /ko/ 的项目页应当输出 noindex,follow，sitemap 里也不该出现。
  for (const [i, s] of SEEDS.entries()) {
    const p = projects[i];
    writeJson(path.join(I18N_DIR, `${p.slug}.zh.json`), {
      slug: p.slug,
      lang: 'zh',
      generated_at: now,
      model: 'seed',
      readme_sha: null,
      one_liner: s.zh.one_liner,
      problem: s.zh.problem,
      features: s.zh.features,
      source_quote: s.description,
      quality: { grounded: false, review: 'seed' },
    });
  }

  writeJson(path.join(DAILY_DIR, `${today}.json`), {
    date: today,
    added: projects.map((p) => p.slug).sort(),
    highlights: projects.slice(0, 3).map((p) => ({ slug: p.slug, reason: `score ${p.gate.score} · ★${p.metrics.stars}` })),
  });

  console.log(`已写入 ${projects.length} 条种子项目（A ${counts.tier_a} / B ${counts.tier_b}）`);
  console.log('→ data/registry.json · data/i18n/*.zh.json · data/daily/' + today + '.json');
  console.log('\n注意：seed 只用于验证构建结构；真实数据请跑 npm run radar。');
})();
