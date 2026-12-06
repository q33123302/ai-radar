/**
 * AI 编程工具配置互转 —— 纯前端，绝不上传。
 *
 * 为什么需要它：各家 MCP 配置格式不互通，且差异不止是文件名。
 *    Claude Desktop / Claude Code / Cursor / Gemini → JSON 的 `mcpServers`
 *    VS Code                                       → JSON 的 `servers`（键名不同！）
 *    Codex                                         → TOML 的 `[mcp_servers.x]`
 *    远程地址字段名：Windsurf 用 serverUrl，Gemini CLI 用 httpUrl，其余用 url
 *
 * 格式表带 verified 日期：这几家 2025 年改过至少两轮（Codex 从 config.json 迁到
 * config.toml，Cursor 从 .cursorrules 迁到 .cursor/rules/*.mdc）。
 * 硬编码不写日期，三个月后就是错的。
 */

import { serversToToml, parseTomlServers } from './toml';

export interface FormatDef {
  id: string;
  label: string;
  file: string;
  syntax: 'json' | 'toml';
  rootKey: 'mcpServers' | 'servers' | 'toml';
  /**
   * 远程服务地址字段名。各家不一样：
   *   Claude / Cursor / VS Code / Codex → url
   *   Windsurf                          → serverUrl
   *   Gemini CLI                        → httpUrl
   * 早期四个 JSON 目标都写死 url，导致转换结果完全一致、粘过去不生效。
   */
  remoteKey: 'url' | 'serverUrl' | 'httpUrl';
  verified: string;
}

export const FORMATS: FormatDef[] = [
  {
    id: 'claude',
    label: 'Claude Desktop / Claude Code',
    file: 'claude_desktop_config.json (desktop) · .mcp.json (Claude Code, project)',
    syntax: 'json',
    rootKey: 'mcpServers',
    remoteKey: 'url',
    verified: '2026-12-05',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    file: '.cursor/mcp.json (project) · ~/.cursor/mcp.json (global)',
    syntax: 'json',
    rootKey: 'mcpServers',
    remoteKey: 'url',
    verified: '2026-12-05',
  },
  {
    id: 'vscode',
    label: 'VS Code (Copilot)',
    file: '.vscode/mcp.json',
    syntax: 'json',
    rootKey: 'servers',
    remoteKey: 'url',
    verified: '2026-12-05',
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    file: '~/.codex/config.toml',
    syntax: 'toml',
    rootKey: 'toml',
    remoteKey: 'url',
    verified: '2026-12-05',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    file: '~/.gemini/settings.json',
    syntax: 'json',
    rootKey: 'mcpServers',
    remoteKey: 'httpUrl',
    verified: '2026-12-05',
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    file: '~/.codeium/windsurf/mcp_config.json',
    syntax: 'json',
    rootKey: 'mcpServers',
    remoteKey: 'serverUrl',
    verified: '2026-12-05',
  },
];

/** 规则文件（Markdown 类）在各工具里的位置。内容是纯文本，不转换，只告诉用户放哪。 */export const RULE_FILES: { tool: string; path: string; note: string }[] = [
  { tool: 'Claude Code', path: 'CLAUDE.md', note: 'project root; also reads ~/.claude/CLAUDE.md' },
  { tool: 'Codex CLI', path: 'AGENTS.md', note: 'project root; Codex reads this, not CLAUDE.md' },
  { tool: 'Cursor', path: '.cursor/rules/*.mdc', note: 'legacy .cursorrules still works; new format is the .mdc dir' },
  { tool: 'Windsurf', path: '.windsurfrules', note: 'project root' },
  { tool: 'GitHub Copilot', path: '.github/copilot-instructions.md', note: 'repo level' },
  { tool: 'Gemini CLI', path: 'GEMINI.md', note: 'project root' },
];

/* ───────────────────── 解析 ───────────────────── */

export type Servers = Record<string, Record<string, unknown>>;

export interface ParseResult {
  ok: boolean;
  servers: Servers;
  syntax: 'json' | 'toml' | 'unknown';
  error?: string;
}

/** 宽松 JSON：去掉尾逗号与 // 注释后再试一次 */
function parseJsonLoose(text: string): unknown | null {
  const t = text.trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    const stripped = t
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/,(\s*[}\]])/g, '$1');
    try {
      return JSON.parse(stripped);
    } catch {
      return null;
    }
  }
}

/** 极简 TOML 解析：只认 [mcp_servers.x] 与 [mcp_servers.x.env] 子表 */

export function parseInput(text: string): ParseResult {
  const t = text.trim();
  if (!t) return { ok: false, servers: {}, syntax: 'unknown', error: 'empty' };

  /**
   * TOML 必须先判。
   *
   * Codex 的 `config.toml` 以 `[mcp_servers.filesystem]` 开头，而 `[` 同时也是
   * JSON 数组的开头 —— 早期把 `startsWith('{') || startsWith('[')` 放在前面，
   * 于是所有 Codex 配置都被截胡进 JSON 分支，直接报「JSON 解析失败」，
   * 下面写得很完整的 TOML 解析器根本走不到。
   */
  if (/\[mcp_servers\./.test(t)) {
    const servers = parseTomlServers(t) as Servers;
    if (!Object.keys(servers).length) {
      return { ok: false, servers: {}, syntax: 'toml', error: 'no-servers' };
    }
    return { ok: true, servers: normalizeIn(servers), syntax: 'toml' };
  }

  if (t.startsWith('{') || t.startsWith('[')) {
    const obj = parseJsonLoose(t) as Record<string, unknown> | null;
    if (!obj || typeof obj !== 'object') {
      return { ok: false, servers: {}, syntax: 'json', error: 'invalid-json' };
    }
    const servers = (obj.mcpServers ?? obj.servers ?? obj) as Servers;
    if (!servers || typeof servers !== 'object') {
      return { ok: false, servers: {}, syntax: 'json', error: 'no-servers' };
    }
    return { ok: true, servers: normalizeIn(servers), syntax: 'json' };
  }

  return { ok: false, servers: {}, syntax: 'unknown', error: 'unrecognized' };
}

/**
 * 输入归一：把各家的方言字段名统一成内部标准名。
 *
 * 不做这一步的话，从 Codex 粘过来的 `http_headers`、从 Windsurf 粘过来的
 * `serverUrl`、从 Gemini 粘过来的 `httpUrl` 都认不出来，转出去会变成空配置。
 */
function normalizeIn(servers: Servers): Servers {
  const out: Servers = {};
  for (const [name, raw] of Object.entries(servers)) {
    const d = { ...(raw ?? {}) } as Record<string, unknown>;

    if (d.http_headers && !d.headers) {
      d.headers = d.http_headers;
      delete d.http_headers;
    }
    for (const alt of ['serverUrl', 'httpUrl'] as const) {
      if (typeof d[alt] === 'string' && typeof d.url !== 'string') {
        d.url = d[alt];
        delete d[alt];
      }
    }
    // Codex 远程服务不一定带 type，补一个更有用的推断
    if (typeof d.url === 'string' && typeof d.type !== 'string') d.type = 'http';

    out[name] = d;
  }
  return out;
}

/* ───────────────────── 输出 ───────────────────── */

export function renderOutput(servers: Servers, formatId: string): { text: string; format: 'json' | 'toml' } {
  const fmt = FORMATS.find((f) => f.id === formatId) ?? FORMATS[0];

  if (fmt.syntax === 'toml') {
    return { text: serversToToml(servers), format: 'toml' };
  }

  // 远程服务的地址字段名各家不同，必须按目标客户端改名，否则「转换成功但粘过去不生效」
  const mapped: Servers = {};
  for (const [name, def] of Object.entries(servers)) {
    const d = { ...(def ?? {}) } as Record<string, unknown>;
    if (typeof d.url === 'string' && fmt.remoteKey !== 'url') {
      d[fmt.remoteKey] = d.url;
      delete d.url;
    }
    mapped[name] = d;
  }

  return {
    text: JSON.stringify({ [fmt.rootKey]: mapped }, null, 2),
    format: 'json',
  };
}

/** 转换时容易丢的东西，主动提示用户 */
export function detectWarnings(input: ParseResult, formatId: string): string[] {
  const out: string[] = [];
  const fmt = FORMATS.find((f) => f.id === formatId);

  for (const [name, def] of Object.entries(input.servers)) {
    const hasUrl = typeof def?.url === 'string';
    const hasCommand = typeof def?.command === 'string';
    if (!hasUrl && !hasCommand) {
      out.push(`"${name}" 既没有 command 也没有 url，目标客户端可能不认。`);
    }
    if (fmt?.id === 'codex' && hasUrl && def?.type === 'sse') {
      out.push(`"${name}" 是 SSE 传输，Codex 对 SSE 支持有限，建议确认版本。`);
    }
    if (fmt?.syntax === 'json' && hasCommand && Array.isArray(def?.args) && (def.args as unknown[]).some((a) => typeof a === 'object')) {
      out.push(`"${name}" 的 args 里有对象，部分客户端只接受字符串数组。`);
    }
  }
  return out;
}
