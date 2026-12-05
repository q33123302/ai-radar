#!/usr/bin/env node
/**
 * 生成实测数据 data/lab.json —— /lab/ 页面读它。
 *
 * 这是「真实实测对比」的素材来源：拿知名 MCP server 的真实 README 跑同一套解析器，
 * 公开哪些能提取到配置、哪些不能。可复现、可核对，不是自吹。
 *
 *   node scripts/radar/lab.mjs
 */

import path from 'node:path';
import { writeJson, DATA, stripBadges, extractConfig, extractToolCount, detectClients, detectSecurity, detectTransport, detectCategory } from './lib.mjs';

const SAMPLES = [
  'modelcontextprotocol/servers',
  'microsoft/playwright-mcp',
  'github/github-mcp-server',
  'upstash/context7',
  'supabase-community/supabase-mcp',
  'exa-labs/exa-mcp-server',
];

async function fetchReadme(repo) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/README.md`, {
    headers: { 'User-Agent': 'ai-radar-bot' },
  });
  if (!res.ok) return null;
  return res.text();
}

(async () => {
  const samples = [];

  for (const repo of SAMPLES) {
    const md = await fetchReadme(repo);
    if (!md) {
      samples.push({ repo, ok: false, reason: 'fetch-failed' });
      continue;
    }

    const clean = stripBadges(md);
    const parsed = extractConfig(md);
    const clients = detectClients(md, parsed);
    const security = detectSecurity(md, parsed);
    const transport = detectTransport(md, parsed);
    const toolCount = extractToolCount(md);
    const category = detectCategory([], md.slice(0, 300));

    samples.push({
      repo,
      ok: true,
      readme_len: clean.length,
      configs: parsed.configs.length,
      commands: parsed.commands.length,
      clients,
      transport,
      category,
      tool_count: toolCount,
      api_key: security.needs_api_key,
      passes_gate1: clean.length >= 1500,
      passes_gate4: parsed.configs.length > 0 || parsed.commands.length > 0,
    });
  }

  const ok = samples.filter((s) => s.ok);
  const summary = {
    total: samples.length,
    fetched: ok.length,
    with_config: ok.filter((s) => s.configs > 0).length,
    with_commands: ok.filter((s) => s.commands > 0).length,
    with_clients: ok.filter((s) => s.clients.length > 0).length,
    gate1_pass: ok.filter((s) => s.passes_gate1).length,
    gate4_pass: ok.filter((s) => s.passes_gate4).length,
  };

  writeJson(path.join(DATA, 'lab.json'), {
    generated_at: new Date().toISOString(),
    parser_version: 'loose-json + category-v2',
    samples,
    summary,
  });

  console.log(`样本 ${summary.total} 个 · 抓到 ${summary.fetched}`);
  console.log(`配置块 ${summary.with_config} · 命令 ${summary.with_commands} · 客户端 ${summary.with_clients}`);
  console.log(`门 1 通过 ${summary.gate1_pass} · 门 4 通过 ${summary.gate4_pass}`);
})();
