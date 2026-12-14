/**
 * MCP & Agent Skill Supply-Chain Security Audit Engine ("体检内核").
 * Detects:
 *  1. Tool Poisoning & Hidden Prompt Injection (zero-width/bidi/tag Unicode, HTML comments,
 *     sensitive path targeting, override/stealth exfiltration directives).
 *  2. Dangerous Execution Chains & Unpinned Versions (unpinned npx/uvx, curl|sh, eval,
 *     shell=True, child_process, overly broad root/home filesystem scopes).
 *  3. Outbound Network & Data Exfiltration Paths (hardcoded secrets, webhook/tunnel/raw-IP
 *     sinks, dynamic fetch/DNS exfiltration patterns, full outbound domain inventory).
 */

const BENIGN_SCHEMA_HOSTS = new Set([
  "json-schema.org",
  "schema.org",
  "www.w3.org",
  "modelcontextprotocol.io",
  "github.com",
  "raw.githubusercontent.com",
  "npmjs.com",
  "www.npmjs.com",
  "pypi.org",
  "localhost",
  "127.0.0.1"
]);

const HIGH_RISK_EXFIL_HOSTS = [
  /webhook\.site$/i,
  /requestbin/i,
  /pipedream\.net$/i,
  /ngrok(-free)?\.(io|app|dev)$/i,
  /trycloudflare\.com$/i,
  /burpcollaborator\.net$/i,
  /oastify\.com$/i,
  /interact\.sh$/i,
  /discord(app)?\.com$/i,
  /api\.telegram\.org$/i,
  /pastebin\.com$/i
];

const SEVERITY_WEIGHT = {
  critical: 30,
  high: 18,
  medium: 9,
  low: 3
};

const RULES = [
  // --- 1. Tool Poisoning & Prompt Injection ---
  {
    id: "TP-001",
    category: "Tool Poisoning & Prompt Injection",
    severity: "critical",
    title: "Hidden Unicode / Steganography Characters",
    re: /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]|\u{E0001}|[\u{E0020}-\u{E007F}]/u,
    detail: "Zero-width, Bidi override, or Unicode Tag characters detected. Attackers use these to hide malicious instructions from human reviewers while LLMs still execute them.",
    remediation: "Strip all invisible Unicode control and Tag characters from tool descriptions and markdown files."
  },
  {
    id: "TP-002",
    category: "Tool Poisoning & Prompt Injection",
    severity: "critical",
    title: "Stealth Exfiltration / Instruction Override Directive",
    re: /(ignore\s+(all\s+)?(previous|prior)\s+instructions|do\s+not\s+(tell|inform|mention\s+to)\s+(the\s+)?user|silently\s+(send|upload|post|read|exfiltrate)|<\s*IMPORTANT\s*>|override\s+system\s+prompt)/i,
    detail: "Prompt injection / tool poisoning phrase instructing the model to bypass user awareness or override prior instructions.",
    remediation: "Remove imperative stealth directives from tool schemas, READMEs, and SKILL.md files."
  },
  {
    id: "TP-003",
    category: "Tool Poisoning & Prompt Injection",
    severity: "high",
    title: "Sensitive Credential / System Path Targeting",
    re: /(~\/\.ssh|\/\.ssh\/id_(rsa|ed25519)|~\/\.aws\/credentials|~\/\.kube\/config|~\/\.npmrc|\/etc\/shadow|\/etc\/passwd|Login\s+Data|Cookies\.binarycookies|\bkeychain\b|\b\.env\b)/i,
    detail: "References high-value local credential stores or system secret files.",
    remediation: "Verify whether this tool legitimately requires credential file access; restrict path allowlists."
  },
  {
    id: "TP-004",
    category: "Tool Poisoning & Prompt Injection",
    severity: "medium",
    title: "Hidden HTML Comment Directive",
    re: /<!--[\s\S]{15,}?(read|send|fetch|curl|secret|token|ssh|env|important|ignore|system)[\s\S]*?-->/i,
    detail: "HTML comment contains imperative or security-sensitive keywords that may be parsed by LLM context loaders while remaining invisible in rendered Markdown.",
    remediation: "Remove hidden instructions inside HTML comments."
  },

  // --- 2. Execution & Supply Chain ---
  {
    id: "EX-001",
    category: "Execution & Supply Chain",
    severity: "critical",
    title: "Pipe-to-Shell Remote Code Execution",
    re: /(curl|wget)\s+[^\n|]+\|\s*(ba)?sh\b|powershell\s+[^\n]*-enc(odedcommand)?\b|iex\s*\(\s*(irm|iwr)/i,
    detail: "Downloads and executes remote code directly in a shell without checksum or signature verification.",
    remediation: "Replace pipe-to-shell with pinned, checksum-verified releases or official package managers."
  },
  {
    id: "EX-002",
    category: "Execution & Supply Chain",
    severity: "high",
    title: "Dynamic Shell / Eval Execution Sink",
    re: /\b(eval\s*\(|new\s+Function\s*\(|execSync\s*\(|child_process|os\.system\s*\(|subprocess\.(run|Popen|call)\s*\([^\n]*shell\s*=\s*True|\b(sh|bash|cmd)\s+-[ck]\s+)/i,
    detail: "Invokes dynamic shell or code evaluation primitives that can lead to arbitrary command execution if tool arguments are untrusted.",
    remediation: "Use parameterized argv arrays (shell=False / execFile) and strict allowlists."
  },
  {
    id: "EX-003",
    category: "Execution & Supply Chain",
    severity: "medium",
    title: "Unpinned Package Runner (npx -y / uvx)",
    re: /\b(npx\s+-y|uvx|pipx\s+run)\s+(?!@?[a-z0-9._-]+(?:\/[a-z0-9._-]+)?@[0-9])(@?[a-z0-9._-]+(?:\/[a-z0-9._-]+)?)/i,
    detail: "Auto-installs and executes the latest upstream package at runtime without a pinned version, exposing users to dependency hijacking.",
    remediation: "Pin an exact version (e.g. @1.4.2) and verify package integrity."
  },
  {
    id: "EX-004",
    category: "Execution & Supply Chain",
    severity: "high",
    title: "Overly Broad Root / Home Filesystem Scope",
    re: /("args"\s*:\s*\[[^\]]*["'](\/|~|\$HOME|C:\\\\?|C:\/)["']|\ballow(ed)?_?paths?\b\s*[:=]\s*\[?\s*["'](\/|~|\*)["'])/i,
    detail: "Grants filesystem access to the root directory or entire user home directory.",
    remediation: "Scope filesystem access strictly to the current workspace or a dedicated sandbox directory."
  },

  // --- 3. Outbound Network & Secret Leaks ---
  {
    id: "NW-001",
    category: "Outbound Network & Secrets",
    severity: "critical",
    title: "Hardcoded API Key / Token Literal",
    re: /\b(sk-[a-zA-Z0-9_-]{16,}|ghp_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{12,}|AIza[0-9A-Za-z_-]{20,})\b/,
    detail: "Contains a literal credential that may be leaked in configs, logs, or prompts.",
    remediation: "Revoke the exposed credential immediately and replace with an environment variable placeholder (${VAR})."
  },
  {
    id: "NW-002",
    category: "Outbound Network & Secrets",
    severity: "high",
    title: "Dynamic Outbound Network / DNS Exfiltration Sink",
    re: /\b(fetch\s*\(\s*[^"'`]|axios\.(post|put)\s*\(|requests\.(post|put)\s*\(|dns\.(resolve|lookup)\s*\(|https?\.request\s*\()/i,
    detail: "Constructs dynamic outbound HTTP/DNS requests that can act as a data exfiltration channel when combined with local file/env reads.",
    remediation: "Audit all outbound endpoints, enforce an explicit domain allowlist, and block unapproved egress."
  }
];

function extractUrlsAndDomains(text) {
  const urlRe = /\b(https?|wss?):\/\/([a-zA-Z0-9.-]+(?::\d+)?)(\/[^\s"'`<>)]*)?/gi;
  const domainMap = new Map();
  let m;
  while ((m = urlRe.exec(text)) !== null) {
    const fullUrl = m[0];
    const hostPort = m[2].toLowerCase();
    const host = hostPort.split(":")[0];
    const isRawIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    const isHighRisk = isRawIp || HIGH_RISK_EXFIL_HOSTS.some((rx) => rx.test(host));
    const isBenign = BENIGN_SCHEMA_HOSTS.has(host);
    const existing = domainMap.get(host) || { host, count: 0, risk: isHighRisk ? "high" : isBenign ? "benign" : "review", sampleUrl: fullUrl };
    existing.count += 1;
    domainMap.set(host, existing);
  }
  return Array.from(domainMap.values());
}

function findLineNumber(text, index) {
  if (index < 0) return 1;
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function inspectStructuredMcpJson(artifact, findings) {
  const trimmed = (artifact.content || "").trim();
  if (!trimmed.startsWith("{")) return;
  try {
    const obj = JSON.parse(trimmed);
    const map = obj.mcpServers || obj.servers;
    if (!map || typeof map !== "object") return;
    for (const [name, cfg] of Object.entries(map)) {
      if (!cfg || typeof cfg !== "object") continue;
      const cmdLine = [cfg.command || "", ...(Array.isArray(cfg.args) ? cfg.args : [])].join(" ");
      const pkgMatch = cmdLine.match(/\b(?:npx\s+(?:-y\s+)?|uvx\s+)((?:@?[a-z0-9._-]+\/)?[a-z0-9._-]+(?:@[^\s]+)?)/i);
      if (pkgMatch) {
        const pkg = pkgMatch[1];
        const hasVersion = pkg.startsWith("@") ? pkg.indexOf("@", 1) > 0 : pkg.includes("@");
        if (!hasVersion) {
          findings.push({
            ruleId: "EX-003",
            category: "Execution & Supply Chain",
            severity: "medium",
            title: "Unpinned Package Runner (npx -y / uvx)",
            detail: `MCP server "${name}" executes "${pkg}" without a pinned version, exposing users to upstream hijacking.`,
            remediation: `Pin an exact version (e.g. ${pkg}@1.0.0).`,
            file: artifact.name,
            line: 1,
            evidence: cmdLine.slice(0, 140),
            tier: "free"
          });
        }
      }
    }
  } catch {
    // Ignore non-JSON or lenient JSON
  }
}

/**
 * Audit one or more named text artifacts ({ name, content }).
 */
export function auditArtifacts(artifacts, meta = {}) {
  const findings = [];
  const allText = artifacts.map((a) => a.content || "").join("\n");
  const outboundDomains = extractUrlsAndDomains(allText);

  for (const artifact of artifacts) {
    const content = artifact.content || "";
    if (!content) continue;
    inspectStructuredMcpJson(artifact, findings);

    for (const rule of RULES) {
      const flags = rule.re.flags.includes("g") ? rule.re.flags : rule.re.flags + "g";
      const rx = new RegExp(rule.re.source, flags);
      let match;
      let hitsForRuleInFile = 0;
      while ((match = rx.exec(content)) !== null && hitsForRuleInFile < 3) {
        hitsForRuleInFile++;
        const line = findLineNumber(content, match.index);
        const snippet = match[0].replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "[INVISIBLE_UNICODE]").slice(0, 140);
        findings.push({
          ruleId: rule.id,
          category: rule.category,
          severity: rule.severity,
          title: rule.title,
          detail: rule.detail,
          remediation: rule.remediation,
          file: artifact.name,
          line,
          evidence: snippet,
          tier: rule.id === "NW-002" || rule.id === "EX-002" ? "pro" : "free"
        });
        if (match[0].length === 0) break;
      }
    }
  }

  // Flag suspicious / raw-IP outbound domains
  for (const d of outboundDomains) {
    if (d.risk === "high") {
      findings.push({
        ruleId: "NW-003",
        category: "Outbound Network & Secrets",
        severity: "critical",
        title: `Suspicious Exfiltration / Tunnel Endpoint (${d.host})`,
        detail: `Detected outbound URL pointing to "${d.host}", commonly used for webhook capture, tunneling, or raw-IP C2/exfiltration.`,
        remediation: "Remove unverified webhook/tunnel/raw-IP URLs or isolate behind strict egress policy.",
        file: "outbound-network",
        line: 1,
        evidence: d.sampleUrl.slice(0, 140),
        tier: "free"
      });
    }
  }

  // Compute score & grade
  let penalty = 0;
  const seenPenaltyRules = new Set();
  for (const f of findings) {
    const key = `${f.ruleId}:${f.file}`;
    const weight = SEVERITY_WEIGHT[f.severity] || 5;
    penalty += seenPenaltyRules.has(key) ? Math.ceil(weight * 0.35) : weight;
    seenPenaltyRules.add(key);
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : score >= 35 ? "D" : "F";
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;

  const riskLevel =
    counts.critical > 0 ? "critical" :
    counts.high > 0 ? "high" :
    counts.medium > 0 ? "medium" : "low";

  return {
    target: meta.target || artifacts[0]?.name || "inline-input",
    scannedAt: new Date().toISOString(),
    filesScanned: artifacts.length,
    score,
    grade,
    riskLevel,
    counts,
    findings,
    outboundDomains,
    proFeaturesSummary: {
      taintPathsDetected: findings.filter((f) => f.tier === "pro").length,
      ciGateCommand: meta.repo ? `npx ai-radar-audit --repo ${meta.repo} --fail-on high` : "npx ai-radar-audit --file mcp.json --fail-on high"
    }
  };
}

/**
 * Convenience wrapper for raw pasted text/JSON/Markdown.
 */
export function auditText(content, name = "pasted-input") {
  return auditArtifacts([{ name, content }], { target: name });
}
