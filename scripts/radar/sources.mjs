/**
 * 抓取源加载层 —— 把 data/sources.json 变成脚本能直接用的查询。
 *
 * 为什么单独抽出来：
 *   1. fetch.mjs 与 models.mjs 都要读同一份配置，各读一套会漂移；
 *   2. 这段逻辑要能单测（selftest 里验证「没有配置文件时回退到内置默认」
 *      「有配置时按 kind 分发」），埋在 fetch.mjs 里就没法测。
 *
 * 回退规则很重要：CI 环境里 data/sources.json 可能不存在（它是后台生成的），
 * 此时必须回落到内置的 6 个查询，否则线上抓取会突然抓 0 个。
 */

import fs from 'node:fs';
import path from 'node:path';

const DATA = path.resolve(import.meta.dirname, '../../data');
const FILE = path.join(DATA, 'sources.json');

/** 内置默认：与后台首次生成的 sources.json 等价，也是无配置时的兜底 */
export const DEFAULT_GITHUB_QUERIES = [
  { id: 'gh-mcp-new', q: 'topic:mcp-server', window: 'created', projectKind: 'mcp-server' },
  { id: 'gh-mcp-active', q: 'topic:mcp-server stars:>=20', window: 'pushed', projectKind: 'mcp-server' },
  { id: 'gh-mcp-generic', q: 'topic:mcp', window: 'created', projectKind: 'mcp-server' },
  { id: 'gh-agent-skill', q: 'topic:agent-skill', window: 'created', projectKind: 'agent-skill' },
  { id: 'gh-claude-skill', q: 'topic:claude-skill', window: 'created', projectKind: 'agent-skill' },
  { id: 'gh-ai-tool', q: 'mcp in:name,description stars:>=10', window: 'created', projectKind: 'ai-tool' },
];

export const DEFAULT_HF_DAYS = 7;

export function loadSources() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return Array.isArray(raw?.sources) ? raw.sources : [];
  } catch {
    return [];
  }
}

/**
 * 给查询补时间窗口。
 * 用户自己写了 created:/pushed: 就不再加，避免 `created:>A created:>B` 这种非法查询。
 */
export function withWindow(query, window, since) {
  const q = String(query ?? '').trim();
  if (!q) return '';
  if (/(?:created|pushed):/.test(q)) return q;
  const field = window === 'pushed' ? 'pushed' : window === 'none' ? null : 'created';
  return field ? `${q} ${field}:>${since}` : q;
}

function guessProjectKind(query) {
  const q = String(query ?? '');
  if (/mcp-server|mcp\b/i.test(q)) return 'mcp-server';
  if (/agent-skill|claude-skill|skill\b/i.test(q)) return 'agent-skill';
  return 'ai-tool';
}

/**
 * 返回 [{ id, q, kind }]，供 fetch.mjs 直接循环。
 * @param {string} since ISO 日期（30 天窗口的起点）
 */
export function githubQueries(since, sources = loadSources()) {
  const gh = sources.filter((s) => s.enabled !== false && s.kind === 'github' && s.query);
  if (gh.length === 0) {
    return DEFAULT_GITHUB_QUERIES.map((d) => ({ id: d.id, q: withWindow(d.q, d.window, since), kind: d.projectKind }));
  }
  return gh.map((s) => ({
    id: s.id,
    q: withWindow(s.query, s.window ?? 'created', since),
    kind: s.projectKind ?? guessProjectKind(s.query),
  }));
}

/** HuggingFace 源只取第一个启用的（多个源的合并属于二期） */
export function huggingfaceDays(sources = loadSources()) {
  const hf = sources.find((s) => s.enabled !== false && s.kind === 'huggingface');
  const d = Number(hf?.days);
  return Number.isFinite(d) && d > 0 ? d : DEFAULT_HF_DAYS;
}
