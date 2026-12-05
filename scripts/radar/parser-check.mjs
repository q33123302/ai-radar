#!/usr/bin/env node
/**
 * 解析器真实样本检查。
 *
 * selftest 用的是手写 fixture，只能证明「逻辑按我以为的方式工作」。
 * 这里拉真实 README（raw.githubusercontent.com，不消耗 GitHub API 配额），
 * 跑同一套解析器，看它到底能提取出什么 —— 这是「配置提取率」的唯一可信证据。
 *
 *   node scripts/radar/parser-check.mjs
 */

import { stripBadges, extractConfig, detectClients, detectSecurity, detectTransport, detectCategory } from './lib.mjs';

/** 真实存在的 MCP server 仓库，README 用 HEAD 分支（不依赖默认分支名） */
const SAMPLES = [
  { repo: 'modelcontextprotocol/servers', path: 'README.md' },
  { repo: 'microsoft/playwright-mcp', path: 'README.md' },
  { repo: 'github/github-mcp-server', path: 'README.md' },
  { repo: 'upstash/context7', path: 'README.md' },
  { repo: 'supabase-community/supabase-mcp', path: 'README.md' },
  { repo: 'exa-labs/exa-mcp-server', path: 'README.md' },
];

async function fetchReadme(repo, file) {
  const url = `https://raw.githubusercontent.com/${repo}/HEAD/${file}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ai-radar-bot' } });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, text: await res.text() };
}

(async () => {
  let withConfig = 0;
  let withCommands = 0;
  let withClients = 0;
  let withSecurity = 0;
  let total = 0;

  for (const s of SAMPLES) {
    const r = await fetchReadme(s.repo, s.path);
    if (!r.ok) {
      console.log(`\n✗ ${s.repo} — HTTP ${r.status}`);
      continue;
    }
    total++;

    const clean = stripBadges(r.text);
    const parsed = extractConfig(r.text);
    const clients = detectClients(r.text, parsed);
    const security = detectSecurity(r.text, parsed);
    const transport = detectTransport(r.text, parsed);
    const category = detectCategory([], r.text.slice(0, 300));

    const hasCfg = parsed.configs.length > 0;
    const hasCmd = parsed.commands.length > 0;
    if (hasCfg) withConfig++;
    if (hasCmd) withCommands++;
    if (clients.length) withClients++;
    if (security.needs_api_key !== null) withSecurity++;

    console.log(`\n${s.repo}`);
    console.log(`  README ${clean.length} 字符（去徽章后）· 门 1 要求 ≥1500 → ${clean.length >= 1500 ? '通过' : '不通过'}`);
    console.log(`  配置块 ${parsed.configs.length} 个${hasCfg ? '' : ' ← 空'}`);
    if (hasCfg) console.log(`    首个: ${parsed.configs[0].snippet.replace(/\s+/g, ' ').slice(0, 110)}...`);
    console.log(`  安装命令 ${parsed.commands.length} 条${hasCmd ? '' : ' ← 空'}`);
    parsed.commands.slice(0, 3).forEach((c) => console.log(`    $ ${c.cmd.slice(0, 100)}`));
    console.log(`  客户端标签: [${clients.join(', ') || '空'}]`);
    console.log(`  传输: [${transport.join(', ')}]  分类: ${category}`);
    console.log(
      `  安全: apiKey=${security.needs_api_key} local=${security.runs_local} net=${security.network_access} root=${security.needs_root}`
    );
  }

  console.log('\n' + '─'.repeat(52));
  console.log(`样本 ${total} 个`);
  console.log(`  能提取配置块: ${withConfig}/${total}`);
  console.log(`  能提取安装命令: ${withCommands}/${total}`);
  console.log(`  能识别客户端: ${withClients}/${total}`);
  console.log(`  能判定 API Key: ${withSecurity}/${total}`);
  console.log('\n门 4（可解析配置）要求「配置块 或 安装命令」至少一个 —— 上面任一为 0 的仓库会被判 C 档。');
})();
