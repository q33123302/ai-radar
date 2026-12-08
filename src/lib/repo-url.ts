/**
 * 官方 MCP server 的真实仓库地址。
 *
 * 问题：`modelcontextprotocol/server-git` 这种 repo 名是**包名风格**，
 * 实际 GitHub 上并不存在这个独立仓库 —— 它们都在 monorepo 的子目录里。
 * 直接拼 `https://github.com/${repo}` 会 404。
 *
 * 两个 monorepo：
 *   servers          仍在维护的
 *   servers-archived 官方归档的（brave-search / slack / sqlite / puppeteer 都在这里）
 */

const SERVERS = 'https://github.com/modelcontextprotocol/servers/tree/main/src';
const ARCHIVED = 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src';

export const REPO_URL_OVERRIDE: Record<string, string> = {
  // 仍在 server monorepo 里维护的
  'modelcontextprotocol/server-fetch': `${SERVERS}/fetch`,
  'modelcontextprotocol/server-git': `${SERVERS}/git`,
  'modelcontextprotocol/servers-time': `${SERVERS}/time`,
  'modelcontextprotocol/server-memory': `${SERVERS}/memory`,
  'modelcontextprotocol/server-sequential-thinking': `${SERVERS}/sequentialthinking`,
  'modelcontextprotocol/server-everything': `${SERVERS}/everything`,
  'modelcontextprotocol/server-filesystem': `${SERVERS}/filesystem`,
  'modelcontextprotocol/servers': SERVERS.replace('/src', ''),

  // 已被官方归档到 servers-archived
  'modelcontextprotocol/server-brave-search': `${ARCHIVED}/brave-search`,
  'modelcontextprotocol/server-slack': `${ARCHIVED}/slack`,
  'modelcontextprotocol/server-sqlite': `${ARCHIVED}/sqlite`,
  'modelcontextprotocol/server-puppeteer': `${ARCHIVED}/puppeteer`,
  'modelcontextprotocol/server-postgres': `${ARCHIVED}/postgres`,

  // 实测数据里用的是包名，不是仓库名 —— 两条都登记
  'slack/mcp-server': `${ARCHIVED}/slack`,

  // 已迁移到独立仓库
  'modelcontextprotocol/server-github': 'https://github.com/github/github-mcp-server',
};

/** 拿到可用的仓库地址 */
export function repoUrl(repo: string): string {
  return REPO_URL_OVERRIDE[repo] ?? `https://github.com/${repo}`;
}
