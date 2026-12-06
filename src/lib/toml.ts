/**
 * Codex 的 config.toml 读写。
 *
 * 为什么单独抽出来：builder（生成配置）和 convert（互转）都要处理同一套结构，
 * 各写一份必然漂移。两个真实 bug 都出在这里：
 *
 *   1. `headers` 是 JSON 对象，直接 `${JSON.stringify(v)}` 会输出
 *      `headers = {"Authorization":"Bearer xxx"}` —— 这是 JSON 语法，TOML 解析直接报错。
 *      Codex 的对应字段是 `http_headers`，值必须是 TOML 内联表 `{ "A" = "b" }`。
 *   2. 解析时只认 `[mcp_servers.x]`，遇到标准写法 `[mcp_servers.x.env]` 子表就整段丢掉，
 *      用户粘贴自己的 config.toml 会得到空结果。
 */

/** 把 mcpServers 对象渲染成 Codex config.toml 片段 */
export function serversToToml(servers: Record<string, unknown>): string {
  const out: string[] = [];

  for (const [name, raw] of Object.entries(servers)) {
    const s = (raw ?? {}) as Record<string, unknown>;
    const key = name.replace(/[^a-zA-Z0-9_-]/g, '_');
    out.push(`[mcp_servers.${key}]`);

    if (typeof s.command === 'string') out.push(`command = ${JSON.stringify(s.command)}`);
    if (Array.isArray(s.args)) out.push(`args = ${JSON.stringify(s.args)}`);
    /**
     * Codex 的远程 MCP 不需要 `type` 字段 —— 它靠 `url` 是否存在来判定远程，
     * `type = "http"` 是从 Claude/Cursor 的 JSON 格式里带过来的冗余键。
     */
    if (typeof s.url === 'string') out.push(`url = ${JSON.stringify(s.url)}`);

    // 远程服务的自定义头：JSON 里叫 headers，Codex 里叫 http_headers，值必须是内联表
    if (s.headers && typeof s.headers === 'object' && !Array.isArray(s.headers)) {
      out.push(`http_headers = ${inlineTable(s.headers as Record<string, unknown>)}`);
    }

    // 环境变量用子表，贴近 Codex 官方写法，也避免 key 里带点号时被误解析
    if (s.env && typeof s.env === 'object' && !Array.isArray(s.env)) {
      out.push(`[mcp_servers.${key}.env]`);
      for (const [k, v] of Object.entries(s.env as Record<string, unknown>)) {
        out.push(`${safeKey(k)} = ${tomlValue(v)}`);
      }
    }

    out.push('');
  }

  return out.join('\n').trim();
}

/** 解析 Codex TOML，支持 [mcp_servers.x] 与 [mcp_servers.x.env] 子表 */
export function parseTomlServers(text: string): Record<string, Record<string, unknown>> {
  const servers: Record<string, Record<string, unknown>> = {};
  let cur: Record<string, unknown> | null = null;
  let curEnv: Record<string, unknown> | null = null;

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const envSection = line.match(/^\[mcp_servers\.([^\].]+)\.env\]$/);
    if (envSection) {
      const name = envSection[1];
      servers[name] = servers[name] ?? {};
      curEnv = {};
      servers[name].env = curEnv;
      cur = servers[name];
      continue;
    }

    const section = line.match(/^\[mcp_servers\.([^\]]+)\]$/);
    if (section) {
      cur = servers[section[1]] = servers[section[1]] ?? {};
      curEnv = null;
      continue;
    }

    // 其它表（[server.*]、[profiles.*]）不属于 mcp_servers，跳过但不要误当成 kv
    if (line.startsWith('[')) {
      cur = null;
      curEnv = null;
      continue;
    }

    if (!cur) continue;
    const kv = line.match(/^([A-Za-z0-9_."-]+)\s*=\s*(.+)$/);
    if (!kv) continue;

    const key = kv[1].replace(/^["']|["']$/g, '');
    const val = parseTomlValue(kv[2].trim());
    if (curEnv) curEnv[key] = val;
    else cur[key] = val;
  }

  return servers;
}

/* ───────────────────────── 内部工具 ───────────────────────── */

function inlineTable(obj: Record<string, unknown>): string {
  const pairs = Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)} = ${tomlValue(v)}`);
  return `{ ${pairs.join(', ')} }`;
}

function tomlValue(v: unknown): string {
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return `[${v.map(tomlValue).join(', ')}]`;
  if (v && typeof v === 'object') return inlineTable(v as Record<string, unknown>);
  return JSON.stringify(String(v));
}

function safeKey(k: string): string {
  return /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
}

function parseTomlValue(raw: string): unknown {
  const t = raw.replace(/\s+#.*$/, '').trim();
  if (!t) return '';

  // 内联表 { "A" = "b", c = 1 }
  if (t.startsWith('{')) {
    const inner = t.slice(1, t.lastIndexOf('}'));
    const out: Record<string, unknown> = {};
    for (const part of splitTopLevel(inner)) {
      const m = part.match(/^([^=]+)=\s*(.+)$/);
      if (!m) continue;
      out[m[1].trim().replace(/^["']|["']$/g, '')] = parseTomlValue(m[2].trim());
    }
    return out;
  }

  // 数组
  if (t.startsWith('[')) {
    const inner = t.slice(1, t.lastIndexOf(']'));
    return splitTopLevel(inner).map((x) => parseTomlValue(x.trim()));
  }

  if (t.startsWith('"')) {
    try {
      return JSON.parse(t);
    } catch {
      return t.slice(1, -1);
    }
  }
  if (t.startsWith("'")) return t.slice(1, -1);
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

/** 按顶层逗号切分（跳过字符串与嵌套结构里的逗号） */
function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  let inStr = false;
  let quote = '';

  for (const ch of s) {
    if (inStr) {
      cur += ch;
      if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '{' || ch === '[') depth++;
    if (ch === '}' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
