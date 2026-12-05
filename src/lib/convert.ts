/**
 * AI 编程工具配置互转 —— 纯前端，绝不上传。
 *
 * 为什么需要它：各家 MCP 配置格式不互通，且差异不止是文件名。
 *    Claude Desktop / Claude Code / Cursor / Gemini → JSON 的 `mcpServers`
 *    VS Code                                       → JSON 的 `servers`（键名不同！）
 *    Codex                                         → TOML 的 `[mcp_servers.x]`
 *
 * 格式表带 verified 日期：这几家 2025 年改过至少两轮（Codex 从 config.json 迁到
 * config.toml，Cursor 从 .cursorrules 迁到 .cursor/rules/*.mdc）。
 * 硬编码不写日期，三个月后就是错的。
 */

export interface FormatDef {
  id: string;
  label: string;
  file: string;
  syntax: 'json' | 'toml';
  rootKey: 'mcpServers' | 'servers' | 'toml';
  verified: string;
}

export const FORMATS: FormatDef[] = [
  {
    id: 'claude',
    label: 'Claude Desktop / Claude Code',
    file: 'claude_desktop_config.json（桌面版）· .mcp.json（Claude Code 项目级）',
    syntax: 'json',
    rootKey: 'mcpServers',
    verified: '2026-12-05',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    file: '.cursor/mcp.json（项目级）· ~/.cursor/mcp.json（全局）',
    syntax: 'json',
    rootKey: 'mcpServers',
    verified: '2026-12-05',
  },
  {
    id: 'vscode',
    label: 'VS Code (Copilot)',
    file: '.vscode/mcp.json',
    syntax: 'json',
    rootKey: 'servers',
    verified: '2026-12-05',
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    file: '~/.codex/config.toml',
    syntax: 'toml',
    rootKey: 'toml',
    verified: '2026-12-05',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    file: '~/.gemini/settings.json',
    syntax: 'json',
    rootKey: 'mcpServers',
    verified: '2026-12-05',
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    file: '~/.codeium/windsurf/mcp_config.json',
    syntax: 'json',
    rootKey: 'mcpServers',
    verified: '2026-12-05',
  },
];

/** 规则文件（Markdown 类）在各工具里的位置。内容是纯文本，不转换，只告诉用户放哪。 */
export const RULE_FILES: { tool: string; path: string; note: string }[] = [
  { tool: 'Claude Code', path: 'CLAUDE.md', note: '项目根目录；也读 ~/.claude/CLAUDE.md' },
  { tool: 'Codex CLI', path: 'AGENTS.md', note: '项目根目录；Codex 认这个，不认 CLAUDE.md' },
  { tool: 'Cursor', path: '.cursor/rules/*.mdc', note: '旧的 .cursorrules 仍兼容，但新格式是 mdc 目录' },
  { tool: 'Windsurf', path: '.windsurfrules', note: '项目根目录' },
  { tool: 'GitHub Copilot', path: '.github/copilot-instructions.md', note: '仓库级' },
  { tool: 'Gemini CLI', path: 'GEMINI.md', note: '项目根目录' },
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

/** 极简 TOML 解析：只认 [mcp_servers.x] 与 key = value */
function parseToml(text: string): Servers {
  const servers: Servers = {};
  let cur: Record<string, unknown> | null = null;

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const section = line.match(/^\[mcp_servers\.([^\]]+)\]$/);
    if (section) {
      cur = {};
      servers[section[1]] = cur;
      continue;
    }
    if (!cur) continue;

    const kv = line.match(/^([A-Za-z0-9_.]+)\s*=\s*(.+)$/);
    if (!kv) continue;

    const key = kv[1];
    const rawVal = kv[2].trim();
    let val: unknown;
    try {
      val = JSON.parse(rawVal);
    } catch {
      val = rawVal.replace(/^["']|["']$/g, '');
    }

    // env.XXX = "v" → { env: { XXX: "v" } }
    if (key.startsWith('env.')) {
      const envKey = key.slice(4);
      const env = (cur.env ?? {}) as Record<string, unknown>;
      env[envKey] = val;
      cur.env = env;
    } else {
      cur[key] = val;
    }
  }
  return servers;
}

export function parseInput(text: string): ParseResult {
  const t = text.trim();
  if (!t) return { ok: false, servers: {}, syntax: 'unknown', error: 'empty' };

  if (t.startsWith('{') || t.startsWith('[')) {
    const obj = parseJsonLoose(t) as Record<string, unknown> | null;
    if (!obj || typeof obj !== 'object') {
      return { ok: false, servers: {}, syntax: 'json', error: 'invalid-json' };
    }
    const servers = (obj.mcpServers ?? obj.servers ?? obj) as Servers;
    if (!servers || typeof servers !== 'object') {
      return { ok: false, servers: {}, syntax: 'json', error: 'no-servers' };
    }
    return { ok: true, servers, syntax: 'json' };
  }

  if (/\[mcp_servers\./.test(t)) {
    const servers = parseToml(t);
    if (!Object.keys(servers).length) {
      return { ok: false, servers: {}, syntax: 'toml', error: 'no-servers' };
    }
    return { ok: true, servers, syntax: 'toml' };
  }

  return { ok: false, servers: {}, syntax: 'unknown', error: 'unrecognized' };
}

/* ───────────────────── 输出 ───────────────────── */

function toToml(servers: Servers): string {
  const out: string[] = [];
  for (const [name, def] of Object.entries(servers)) {
    const key = name.replace(/[^a-zA-Z0-9_-]/g, '_');
    out.push(`[mcp_servers.${key}]`);
    for (const [k, v] of Object.entries(def ?? {})) {
      if (k === 'env' && v && typeof v === 'object') {
        for (const [ek, ev] of Object.entries(v as Record<string, unknown>)) {
          out.push(`env.${ek} = ${JSON.stringify(ev)}`);
        }
      } else {
        out.push(`${k} = ${JSON.stringify(v)}`);
      }
    }
    out.push('');
  }
  return out.join('\n').trim();
}

export function renderOutput(servers: Servers, formatId: string): { text: string; format: 'json' | 'toml' } {
  const fmt = FORMATS.find((f) => f.id === formatId) ?? FORMATS[0];

  if (fmt.syntax === 'toml') {
    return { text: toToml(servers), format: 'toml' };
  }
  return {
    text: JSON.stringify({ [fmt.rootKey]: servers }, null, 2),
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
