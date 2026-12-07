/**
 * 官方 MCP server 的真实仓库地址。
 *
 * 问题：`modelcontextprotocol/server-git` 这种 repo 名是**包名风格**，
 * 实际 GitHub 上并不存在这个独立仓库 —— 它们都在
 * `modelcontextprotocol/servers` monorepo 的子目录里。
 *
 * 直接拼 `https://github.com/${repo}` 会 404。
 * 这里做一张覆盖表，模板查不到时再退回默认拼接。
 */

const SERVERS_MONOREPO = 'https://github.com/modelcontextprotocol/servers/tree/main/src';

export const REPO_URL_OVERRIDE: Record<string, string> = {
  // monorepo 里的官方 server
  'modelcontextprotocol/server-fetch': `${SERVERS_MONOREPO}/fetch`,
  'modelcontextprotocol/server-git': `${SERVERS_MONOREPO}/git`,
  'modelcontextprotocol/servers-time': `${SERVERS_MONOREPO}/time`,
  'modelcontextprotocol/server-memory': `${SERVERS_MONOREPO}/memory`,
  'modelcontextprotocol/server-sequential-thinking': `${SERVERS_MONOREPO}/sequentialthinking`,
  'modelcontextprotocol/server-everything': `${SERVERS_MONOREPO}/everything`,
  'modelcontextprotocol/server-filesystem': `${SERVERS_MONOREPO}/filesystem`,
  'modelcontextprotocol/servers': SERVERS_MONOREPO.replace('/src', ''),

  // 已被官方归档 / 迁移到别处的
  'modelcontextprotocol/server-github': 'https://github.com/github/github-mcp-server',
  'modelcontextprotocol/server-brave-search': `${SERVERS_MONOREPO}/brave-search`,
  'modelcontextprotocol/server-puppeteer': 'https://github.com/modelcontextprotocol/servers-archived/tree/main/src/puppeteer',
  'modelcontextprotocol/server-slack': `${SERVERS_MONOREPO}/slack`,
  'modelcontextprotocol/server-sqlite': `${SERVERS_MONOREPO}/sqlite`,
};

/** 拿到可用的仓库地址 */
export function repoUrl(repo: string): string {
  return REPO_URL_OVERRIDE[repo] ?? `https://github.com/${repo}`;
}
