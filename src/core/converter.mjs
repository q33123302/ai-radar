/**
 * Multi-client MCP & Agent Instruction Config Parser, Validator, and Converter.
 * Supports:
 *  - MCP: claude-desktop, cursor, codex (TOML), vscode, windsurf, antigravity
 *  - Rules/Skills: agents-md, claude-md, skill-md, cursorrules
 */

export const MCP_CLIENTS = [
  { id: "claude-desktop", label: "Claude Desktop", ext: "json", file: "claude_desktop_config.json" },
  { id: "cursor", label: "Cursor", ext: "json", file: ".cursor/mcp.json" },
  { id: "codex", label: "OpenAI Codex CLI", ext: "toml", file: "~/.codex/config.toml" },
  { id: "vscode", label: "VS Code", ext: "json", file: ".vscode/mcp.json" },
  { id: "windsurf", label: "Windsurf", ext: "json", file: "~/.codeium/windsurf/mcp_config.json" },
  { id: "antigravity", label: "Antigravity", ext: "json", file: "mcp_config.json" }
];

export const RULE_FORMATS = [
  { id: "agents-md", label: "AGENTS.md", ext: "md", file: "AGENTS.md" },
  { id: "claude-md", label: "CLAUDE.md", ext: "md", file: "CLAUDE.md" },
  { id: "skill-md", label: "SKILL.md", ext: "md", file: "SKILL.md" },
  { id: "cursorrules", label: ".cursorrules / .mdc", ext: "mdc", file: ".cursor/rules/project.mdc" }
];

const SECRET_LITERAL_RE = /^(sk-[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{10,}|AIza[0-9A-Za-z_-]{20,})$/;
const PLACEHOLDER_RE = /^(\$\{[A-Z0-9_]+\}|\$[A-Z0-9_]+|<[A-Z0-9_-]+>|YOUR_[A-Z0-9_]+)$/i;

/**
 * Strip JS-style line/block comments and trailing commas for lenient JSON parsing.
 */
function parseLenientJson(raw) {
  const noBlock = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  const noLine = noBlock.replace(/^\s*\/\/.*$/gm, "");
  const noTrailing = noLine.replace(/,\s*([}\]])/g, "$1");
  return JSON.parse(noTrailing);
}

/**
 * Parse Codex TOML [mcp_servers.<name>] blocks into a canonical server map.
 */
export function parseCodexToml(raw) {
  const servers = {};
  let currentServer = null;
  let inEnv = false;

  const lines = raw.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      const section = sectionMatch[1].trim();
      const envMatch = section.match(/^mcp_servers\.([a-zA-Z0-9_-]+)\.env$/);
      const srvMatch = section.match(/^mcp_servers\.([a-zA-Z0-9_-]+)$/);
      if (envMatch) {
        currentServer = envMatch[1];
        inEnv = true;
        servers[currentServer] ||= { env: {} };
      } else if (srvMatch) {
        currentServer = srvMatch[1];
        inEnv = false;
        servers[currentServer] ||= {};
      } else {
        currentServer = null;
        inEnv = false;
      }
      continue;
    }

    if (!currentServer) continue;
    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1];
    const valRaw = kv[2].trim();

    let val;
    if (valRaw.startsWith("[")) {
      try {
        val = JSON.parse(valRaw.replace(/'/g, '"'));
      } catch {
        val = valRaw;
      }
    } else if ((valRaw.startsWith('"') && valRaw.endsWith('"')) || (valRaw.startsWith("'") && valRaw.endsWith("'"))) {
      val = valRaw.slice(1, -1);
    } else if (valRaw === "true" || valRaw === "false") {
      val = valRaw === "true";
    } else if (/^\d+$/.test(valRaw)) {
      val = Number(valRaw);
    } else {
      val = valRaw;
    }

    if (inEnv) {
      servers[currentServer].env ||= {};
      servers[currentServer].env[key] = String(val);
    } else {
      servers[currentServer][key] = val;
    }
  }
  return servers;
}

/**
 * Serialize canonical server map to Codex TOML.
 */
export function serializeCodexToml(servers) {
  const blocks = [];
  for (const [name, cfg] of Object.entries(servers)) {
    const safeName = /^[a-zA-Z0-9_-]+$/.test(name) ? name : `"${name}"`;
    const lines = [`[mcp_servers.${safeName}]`];
    const url = cfg.url || cfg.serverUrl;
    if (url) {
      lines.push(`url = ${JSON.stringify(url)}`);
    } else if (cfg.command) {
      lines.push(`command = ${JSON.stringify(cfg.command)}`);
      if (Array.isArray(cfg.args) && cfg.args.length > 0) {
        lines.push(`args = ${JSON.stringify(cfg.args)}`);
      }
    }
    if (cfg.env && Object.keys(cfg.env).length > 0) {
      lines.push("");
      lines.push(`[mcp_servers.${safeName}.env]`);
      for (const [ek, ev] of Object.entries(cfg.env)) {
        lines.push(`${ek} = ${JSON.stringify(String(ev))}`);
      }
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n") + "\n";
}

/**
 * Detect whether raw input is an MCP config or a Rule/Skill markdown file.
 */
export function detectFormat(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "claude-desktop";
  if (trimmed.startsWith("{")) {
    try {
      const obj = parseLenientJson(trimmed);
      if (obj.servers && !obj.mcpServers) return "vscode";
      if (obj.mcpServers) {
        const first = Object.values(obj.mcpServers)[0];
        if (first && first.serverUrl) return "windsurf";
        return "claude-desktop";
      }
      if (obj.command || obj.url || obj.serverUrl) return "claude-desktop";
    } catch {
      return "claude-desktop";
    }
  }
  if (/^\[mcp_servers\./m.test(trimmed)) return "codex";
  if (/^---\s*\r?\n[\s\S]*?\bglobs\s*:/m.test(trimmed) || /^---\s*\r?\n[\s\S]*?\balwaysApply\s*:/m.test(trimmed)) {
    return "cursorrules";
  }
  if (/^---\s*\r?\n[\s\S]*?\bname\s*:/m.test(trimmed)) return "skill-md";
  if (/^#\s*CLAUDE/im.test(trimmed)) return "claude-md";
  if (/^#/m.test(trimmed)) return "agents-md";
  return "claude-desktop";
}

/**
 * Normalize any supported MCP client config into { [serverName]: { command?, args?, env?, url?, headers? } }.
 */
export function parseMcpConfig(raw, sourceFormat) {
  const fmt = sourceFormat === "auto" || !sourceFormat ? detectFormat(raw) : sourceFormat;
  if (fmt === "codex") {
    const servers = parseCodexToml(raw);
    if (Object.keys(servers).length === 0) {
      throw new Error("No [mcp_servers.<name>] blocks found in Codex TOML.");
    }
    return { sourceFormat: fmt, servers };
  }

  const parsed = parseLenientJson(raw);
  let rawMap = {};
  if (parsed.mcpServers && typeof parsed.mcpServers === "object") {
    rawMap = parsed.mcpServers;
  } else if (parsed.servers && typeof parsed.servers === "object") {
    rawMap = parsed.servers;
  } else if (parsed.command || parsed.url || parsed.serverUrl) {
    rawMap = { "mcp-server": parsed };
  } else {
    throw new Error("Expected 'mcpServers', 'servers', or a single server object with 'command'/'url'.");
  }

  const servers = {};
  for (const [name, cfg] of Object.entries(rawMap)) {
    if (!cfg || typeof cfg !== "object") continue;
    const entry = {};
    if (cfg.command) entry.command = String(cfg.command);
    if (Array.isArray(cfg.args)) entry.args = cfg.args.map(String);
    if (cfg.env && typeof cfg.env === "object") {
      entry.env = Object.fromEntries(Object.entries(cfg.env).map(([k, v]) => [k, String(v)]));
    }
    if (cfg.url || cfg.serverUrl) entry.url = String(cfg.url || cfg.serverUrl);
    if (cfg.headers && typeof cfg.headers === "object") entry.headers = cfg.headers;
    servers[name] = entry;
  }
  return { sourceFormat: fmt, servers };
}

/**
 * Validate canonical MCP servers for required fields, unpinned runners, secret literals, and path portability.
 */
export function validateMcpServers(servers, targetClient) {
  const diagnostics = [];
  const entries = Object.entries(servers);
  if (entries.length === 0) {
    diagnostics.push({ severity: "error", code: "EMPTY_SERVERS", message: "No MCP server entries defined." });
    return diagnostics;
  }

  for (const [name, cfg] of entries) {
    if (!cfg.command && !cfg.url) {
      diagnostics.push({
        severity: "error",
        server: name,
        code: "MISSING_TRANSPORT",
        message: `Server "${name}" must specify either "command" (stdio) or "url" (HTTP/SSE).`
      });
    }

    if (cfg.command && cfg.args && !Array.isArray(cfg.args)) {
      diagnostics.push({
        severity: "error",
        server: name,
        code: "INVALID_ARGS",
        message: `Server "${name}" has non-array "args".`
      });
    }

    // Check unpinned npx/uvx
    const cmdLine = [cfg.command || "", ...(cfg.args || [])].join(" ");
    if (/\bnpx\s+(-y\s+)?(@?[a-z0-9._-]+\/)?[a-z0-9._-]+(?:\s|$)/i.test(cmdLine)) {
      const pkgMatch = cmdLine.match(/\bnpx\s+(?:-y\s+)?((?:@?[a-z0-9._-]+\/)?[a-z0-9._-]+(?:@[^\s]+)?)/i);
      const pkg = pkgMatch?.[1] || "";
      const hasVersion = pkg.startsWith("@") ? pkg.indexOf("@", 1) > 0 : pkg.includes("@");
      if (!hasVersion) {
        diagnostics.push({
          severity: "warning",
          server: name,
          code: "UNPINNED_NPX",
          message: `Server "${name}" uses unpinned npx package "${pkg}". Pin an exact version (e.g. ${pkg}@1.2.3) to prevent supply-chain drift.`
        });
      }
    }

    // Check path portability
    for (const arg of cfg.args || []) {
      if (/^[A-Za-z]:\\/.test(arg) || /^\/(Users|home)\/[^/]+/.test(arg)) {
        diagnostics.push({
          severity: "warning",
          server: name,
          code: "HOST_SPECIFIC_PATH",
          message: `Server "${name}" contains host-specific path "${arg}". Consider using relative paths or environment variables.`
        });
      }
    }

    // Check env placeholders vs hardcoded secrets
    if (cfg.env) {
      for (const [k, v] of Object.entries(cfg.env)) {
        if (!v || String(v).trim() === "") {
          diagnostics.push({
            severity: "warning",
            server: name,
            code: "EMPTY_ENV",
            message: `Env var "${k}" in "${name}" is empty. Use a placeholder like "\${${k}}".`
          });
        } else if (SECRET_LITERAL_RE.test(String(v))) {
          diagnostics.push({
            severity: "error",
            server: name,
            code: "HARDCODED_SECRET",
            message: `Env var "${k}" in "${name}" contains a hardcoded secret literal! Replace with "\${${k}}".`
          });
        } else if (/(KEY|TOKEN|SECRET|PASS)/i.test(k) && !PLACEHOLDER_RE.test(String(v))) {
          diagnostics.push({
            severity: "info",
            server: name,
            code: "ENV_LITERAL_CHECK",
            message: `Env var "${k}" in "${name}" looks like a literal value. Verify it is not a real credential before sharing.`
          });
        }
      }
    }

    if (targetClient === "claude-desktop" && cfg.url && !cfg.command) {
      diagnostics.push({
        severity: "info",
        server: name,
        code: "REMOTE_MCP_BRIDGE",
        message: `Claude Desktop local config historically prefers stdio; remote URL "${cfg.url}" may require mcp-remote or Connectors UI.`
      });
    }
  }

  return diagnostics;
}

/**
 * Serialize canonical MCP servers into a specific client format.
 */
export function serializeMcpConfig(servers, targetClient) {
  if (targetClient === "codex") {
    return serializeCodexToml(servers);
  }

  if (targetClient === "vscode") {
    const out = { servers: {} };
    for (const [name, cfg] of Object.entries(servers)) {
      if (cfg.url) {
        out.servers[name] = { type: "http", url: cfg.url, ...(cfg.headers ? { headers: cfg.headers } : {}) };
      } else {
        out.servers[name] = {
          type: "stdio",
          command: cfg.command || "npx",
          args: cfg.args || [],
          ...(cfg.env && Object.keys(cfg.env).length ? { env: cfg.env } : {})
        };
      }
    }
    return JSON.stringify(out, null, 2) + "\n";
  }

  const useServerUrl = targetClient === "windsurf" || targetClient === "antigravity";
  const out = { mcpServers: {} };
  for (const [name, cfg] of Object.entries(servers)) {
    const entry = {};
    if (cfg.url) {
      entry[useServerUrl ? "serverUrl" : "url"] = cfg.url;
      if (cfg.headers) entry.headers = cfg.headers;
    } else {
      entry.command = cfg.command || "npx";
      entry.args = cfg.args || [];
      if (cfg.env && Object.keys(cfg.env).length) entry.env = cfg.env;
    }
    out.mcpServers[name] = entry;
  }
  return JSON.stringify(out, null, 2) + "\n";
}

/**
 * Parse Markdown frontmatter + body for AGENTS.md / CLAUDE.md / SKILL.md / .cursorrules.
 */
export function parseRuleMarkdown(raw) {
  const trimmed = raw.trim();
  const fmMatch = trimmed.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
  const meta = {};
  let body = trimmed;
  if (fmMatch) {
    body = fmMatch[2].trim();
    for (const line of fmMatch[1].split(/\r?\n/)) {
      const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (kv) {
        meta[kv[1].trim()] = kv[2].trim().replace(/^["']|["']$/g, "");
      }
    }
  }
  return { meta, body };
}

/**
 * Convert between AGENTS.md, CLAUDE.md, SKILL.md, and .cursorrules/.mdc.
 */
export function convertRuleFormat(raw, targetFormat, metaOverrides = {}) {
  const { meta, body } = parseRuleMarkdown(raw);
  const diagnostics = [];

  const titleFromBody = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const name = metaOverrides.name || meta.name || (titleFromBody ? titleFromBody.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "custom-agent-skill");
  const description = metaOverrides.description || meta.description || titleFromBody || "Project instructions and workflow rules.";

  if (!body) {
    diagnostics.push({ severity: "error", code: "EMPTY_BODY", message: "Rule/Skill body is empty." });
  }

  let output = "";
  if (targetFormat === "skill-md") {
    if (!meta.name) {
      diagnostics.push({ severity: "info", code: "SYNTHESIZED_FRONTMATTER", message: `Generated SKILL.md frontmatter name="${name}".` });
    }
    output = `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`;
  } else if (targetFormat === "cursorrules") {
    const globs = meta.globs || "**/*";
    const alwaysApply = meta.alwaysApply || "true";
    output = `---\ndescription: ${description}\nglobs: ${globs}\nalwaysApply: ${alwaysApply}\n---\n\n${body}\n`;
  } else if (targetFormat === "claude-md") {
    const heading = /^#\s+/m.test(body) ? "" : `# CLAUDE.md\n\n`;
    output = `${heading}${body}\n`;
  } else {
    const heading = /^#\s+/m.test(body) ? "" : `# AGENTS.md\n\n`;
    output = `${heading}${body}\n`;
  }

  return { targetFormat, output, diagnostics };
}

/**
 * Unified conversion entrypoint for both MCP configs and Rule/Skill markdown.
 */
export function convertConfig({ input, sourceFormat = "auto", targetFormat }) {
  const detected = sourceFormat === "auto" || !sourceFormat ? detectFormat(input) : sourceFormat;
  const isRuleTarget = RULE_FORMATS.some((r) => r.id === targetFormat);
  const isRuleSource = RULE_FORMATS.some((r) => r.id === detected);

  if (isRuleTarget || isRuleSource) {
    const target = isRuleTarget ? targetFormat : "agents-md";
    const res = convertRuleFormat(input, target);
    return {
      kind: "rule",
      sourceFormat: detected,
      targetFormat: target,
      output: res.output,
      diagnostics: res.diagnostics,
      serverCount: 0
    };
  }

  const { sourceFormat: resolvedSource, servers } = parseMcpConfig(input, detected);
  const diagnostics = validateMcpServers(servers, targetFormat);
  const output = serializeMcpConfig(servers, targetFormat);
  return {
    kind: "mcp",
    sourceFormat: resolvedSource,
    targetFormat,
    output,
    diagnostics,
    serverCount: Object.keys(servers).length,
    servers
  };
}
