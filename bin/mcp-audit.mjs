#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { auditText } from "../src/core/auditor.mjs";
import { scanGitHubRepo } from "../src/core/github-scanner.mjs";

const RANK = { low: 1, medium: 2, high: 3, critical: 4 };

function parseArgs(argv) {
  const opts = { failOn: "high", json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--file" || a === "-f") opts.file = argv[++i];
    else if (a === "--repo" || a === "-r") opts.repo = argv[++i];
    else if (a === "--fail-on") opts.failOn = argv[++i] || "high";
    else if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") opts.help = true;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help || (!opts.file && !opts.repo)) {
  console.log("Usage: node bin/mcp-audit.mjs (--file <path> | --repo <owner/repo>) [--fail-on critical|high|medium|low] [--json]");
  process.exit(opts.help ? 0 : 1);
}

const result = opts.repo
  ? (await scanGitHubRepo(opts.repo, { githubToken: process.env.GITHUB_TOKEN || "" })).report
  : auditText(await readFile(opts.file, "utf8"), opts.file);

if (opts.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Target: ${result.target} | Grade ${result.grade} (${result.score}/100) | Risk: ${result.riskLevel.toUpperCase()}`);
  for (const f of result.findings) {
    console.log(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.title} (${f.file}:${f.line})`);
  }
}

const threshold = RANK[opts.failOn] || 3;
const shouldFail = result.findings.some((f) => (RANK[f.severity] || 0) >= threshold);
process.exit(shouldFail ? 2 : 0);
