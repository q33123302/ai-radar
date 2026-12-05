/**
 * MCP 精简组合生成器 —— 纯规则，无 AI。
 *
 * 要解决的问题：装 10 个 MCP server 会让 system prompt 常驻几万 token，
 * 而且同类 server 互相抢工具（两个 filesystem、两个 browser），助手反而更笨。
 * 现有目录站都只做「单条详情」，没人回答「我该装哪几个、会吃多少上下文」。
 *
 * 这里给出：按客户端 + 场景推荐 3–5 个不冲突的 server + Token 估算 + 合并配置。
 *
 * Token 数字是**估算**：单 tool 约 110 token（name + description + inputSchema
 * 序列化后的经验值），server 级描述再加 40。页面必须标明这一点。
 */

import type { Project } from './registry';

export const BUILDER_CLIENTS = ['claude-code', 'cursor', 'codex', 'vscode'] as const;
export type BuilderClient = (typeof BUILDER_CLIENTS)[number];

export const SCENARIOS = ['frontend', 'docs', 'database', 'research', 'browser'] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** 每个场景看重的分类及权重 */
const SCENARIO_CATEGORIES: Record<Scenario, { cat: string; weight: number }[]> = {
  frontend: [
    { cat: 'browser', weight: 100 },
    { cat: 'dev-tools', weight: 70 },
    { cat: 'media', weight: 40 },
    { cat: 'search', weight: 20 },
  ],
  docs: [
    { cat: 'search', weight: 100 },
    { cat: 'productivity', weight: 70 },
    { cat: 'dev-tools', weight: 30 },
  ],
  database: [
    { cat: 'data', weight: 100 },
    { cat: 'cloud', weight: 50 },
    { cat: 'dev-tools', weight: 20 },
  ],
  research: [
    { cat: 'search', weight: 100 },
    { cat: 'data', weight: 60 },
    { cat: 'media', weight: 30 },
  ],
  browser: [
    { cat: 'browser', weight: 100 },
    { cat: 'search', weight: 40 },
  ],
};

export interface BuilderItem {
  slug: string;
  name: string;
  owner: string;
  category: string;
  clients: string[];
  tool_count: number | null;
  configs: { client: string; format: string; snippet: string }[];
  commands: { label: string; cmd: string }[];
  score: number;
  stars: number;
  license: string | null;
}

export function toBuilderItem(p: Project): BuilderItem {
  const [owner, name] = p.repo.full_name.split('/');
  return {
    slug: p.slug,
    name,
    owner,
    category: p.category,
    clients: p.clients,
    tool_count: p.tool_count ?? null,
    configs: p.install.configs,
    commands: p.install.commands,
    score: p.gate.score,
    stars: p.metrics.stars,
    license: p.repo.license,
  };
}

/**
 * 客户端兼容：claude-code 与 claude-desktop 共用同一份 MCP 配置格式，
 * 所以标了 claude-desktop 的项目对 claude-code 用户同样可用。
 */
function supportsClient(item: BuilderItem, client: BuilderClient): boolean {
  if (item.clients.includes(client)) return true;
  if (client === 'claude-code' && item.clients.includes('claude-desktop')) return true;
  if (client === 'vscode' && item.clients.includes('cursor')) return true; // 同为 JSON mcpServers 系
  return false;
}

export interface Recommendation {
  items: BuilderItem[];
  tokens: { total: number; known: number; unknown: number; perTool: number } | null;
  dropped: number;
}

/**
 * 推荐：过滤客户端 → 场景打分 → **同分类只留一个**（这是防冲突的关键）→ 取前 N。
 */
export function recommend(
  all: BuilderItem[],
  { client, scenario, max = 5 }: { client: BuilderClient; scenario: Scenario; max?: number }
): Recommendation {
  const pool = all.filter((i) => supportsClient(i, client));

  const scored = pool
    .map((i) => {
      const w = SCENARIO_CATEGORIES[scenario].find((x) => x.cat === i.category)?.weight ?? 0;
      return { item: i, fit: w + i.score * 0.3 };
    })
    .filter((x) => x.fit > 0)
    .sort((a, b) => b.fit - a.fit);

  const seenCat = new Set<string>();
  const picked: BuilderItem[] = [];
  for (const s of scored) {
    if (seenCat.has(s.item.category)) continue; // 同分类只留分最高的那个
    seenCat.add(s.item.category);
    picked.push(s.item);
    if (picked.length >= max) break;
  }

  return {
    items: picked,
    tokens: estimateTokens(picked),
    dropped: scored.length - picked.length,
  };
}

export function estimateTokens(items: BuilderItem[]) {
  const known = items.filter((i) => i.tool_count != null);
  if (known.length === 0) return null;
  const perTool = 110;
  const serverOverhead = 40;
  const total = known.reduce((sum, i) => sum + (i.tool_count as number) * perTool + serverOverhead, 0);
  return { total, known: known.length, unknown: items.length - known.length, perTool };
}

/* ───────────────────── 配置合并与格式转换 ───────────────────── */

function parseServers(snippet: string): Record<string, unknown> {
  try {
    const obj = JSON.parse(snippet);
    return (obj.mcpServers ?? obj.servers ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** 合并多个 server 的配置；找不到配置的项目跳过 */
export function mergeServers(items: BuilderItem[]): { servers: Record<string, unknown>; missing: string[] } {
  const servers: Record<string, unknown> = {};
  const missing: string[] = [];
  for (const i of items) {
    if (!i.configs.length) {
      missing.push(i.name);
      continue;
    }
    Object.assign(servers, parseServers(i.configs[0].snippet));
  }
  return { servers, missing };
}

/** 把 server 定义转成 TOML（Codex 的 ~/.codex/config.toml 格式） */
function toToml(servers: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [name, raw] of Object.entries(servers)) {
    const s = raw as Record<string, unknown>;
    lines.push(`[mcp_servers.${name.replace(/[^a-zA-Z0-9_-]/g, '_')}]`);
    if (typeof s.command === 'string') lines.push(`command = ${JSON.stringify(s.command)}`);
    if (Array.isArray(s.args)) lines.push(`args = ${JSON.stringify(s.args)}`);
    if (typeof s.url === 'string') lines.push(`url = ${JSON.stringify(s.url)}`);
    if (typeof s.type === 'string') lines.push(`type = ${JSON.stringify(s.type)}`);
    if (s.env && typeof s.env === 'object') {
      for (const [k, v] of Object.entries(s.env as Record<string, string>)) {
        lines.push(`env.${k} = ${JSON.stringify(v)}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

/**
 * 按目标客户端输出配置文本。
 *
 * 各家的真实差异（这是互转器存在的理由）：
 *   Claude / Cursor / Gemini  → JSON 的 `mcpServers`
 *   VS Code                   → JSON 的 `servers`（不是 mcpServers）
 *   Codex                     → TOML 的 `[mcp_servers.x]`
 */
export function renderConfig(
  items: BuilderItem[],
  client: BuilderClient
): { text: string; format: 'json' | 'toml'; missing: string[] } {
  const { servers, missing } = mergeServers(items);

  if (client === 'codex') {
    return { text: toToml(servers), format: 'toml', missing };
  }
  if (client === 'vscode') {
    return { text: JSON.stringify({ servers }, null, 2), format: 'json', missing };
  }
  return { text: JSON.stringify({ mcpServers: servers }, null, 2), format: 'json', missing };
}
