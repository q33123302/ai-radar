/**
 * 把 12-06 在本机跑出来的 10 个有效实测，全部在云端重测一遍。
 *
 * 规则：本机不跑探针。历史数据即使结果相同，也要在云端复核，
 * 因为环境不同（Windows vs Debian）可能影响冷启动时间和部分 server 的行为。
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const KEY = fs
  .readFileSync(path.join(ROOT, '.env.local'), 'utf8')
  .match(/^INSTABOX_API_KEY=(.+)$/m)?.[1]
  ?.trim();

const MACHINE = 'm_agrc7yd6is2sph3yrz46h4rlmy';
const API = 'https://api.instabox.sh';

const TARGETS = [
  ['ChromeDevTools/chrome-devtools-mcp', 'npx chrome-devtools-mcp@latest', ''],
  ['firecrawl/firecrawl-mcp-server', 'npx -y firecrawl-mcp', 'FIRECRAWL_API_KEY=placeholder'],
  ['makenotion/notion-mcp-server', 'npx -y @notionhq/notion-mcp-server', 'NOTION_TOKEN=placeholder'],
  ['microsoft/playwright-mcp', 'npx @playwright/mcp@latest --headless', ''],
  ['modelcontextprotocol/server-github', 'npx -y @modelcontextprotocol/server-github', 'GITHUB_PERSONAL_ACCESS_TOKEN=placeholder'],
  ['modelcontextprotocol/server-memory', 'npx -y @modelcontextprotocol/server-memory', ''],
  ['modelcontextprotocol/server-puppeteer', 'npx -y @modelcontextprotocol/server-puppeteer', ''],
  ['modelcontextprotocol/server-sequential-thinking', 'npx -y @modelcontextprotocol/server-sequential-thinking', ''],
  ['modelcontextprotocol/servers', 'npx -y @modelcontextprotocol/server-filesystem /tmp', ''],
  ['upstash/context7', 'npx -y @upstash/context7-mcp', ''],
];

async function exec(cmd, timeout = 60) {
  const r = await fetch(`${API}/v1/machines/${MACHINE}/exec`, {
    method: 'POST',
    headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd, timeout }),
  });
  if (!r.ok) throw new Error(`exec ${r.status}: ${await r.text()}`);
  return r.json();
}

console.log(`在云端重测 ${TARGETS.length} 个（本机不参与）\n`);

const lines = [];
for (const [repo, cmd, env] of TARGETS) {
  process.stdout.write(`  ${repo.padEnd(46)}`);
  const shellCmd = `cd /data/batch && node one.mjs ${JSON.stringify(repo)} ${JSON.stringify(cmd)} ${JSON.stringify(env)} 2>&1 | tail -1`;
  try {
    const r = await exec(shellCmd, 150);
    const out = (r.stdout ?? '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
    if (!out) {
      console.log('✗ 无输出');
      continue;
    }
    const j = JSON.parse(out);
    if (j.ok) {
      console.log(`✓ ${String(j.exact_tokens).padStart(6)} tok  ${String(j.real_tool_count).padStart(2)} tools  ${j.elapsed_ms}ms`);
      // 把命令一起带出去，落盘时要用
      lines.push({ ...j, _cmd: cmd, _env: env });
    } else {
      console.log(`✗ ${j.phase}: ${String(j.error).slice(0, 50)}`);
    }
  } catch (e) {
    console.log(`✗ ${e.message.slice(0, 50)}`);
  }
  await new Promise((r) => setTimeout(r, 1200));
}

// 落盘
const now = new Date().toISOString();
for (const j of lines) {
  const slug = j.repo.replace('/', '--').replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase();
  const file = path.join(ROOT, 'data', 'lab', `${slug}.json`);

  let prev = null;
  try {
    prev = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}

  const snap = {
    probed_at: now,
    ok: true,
    phase: 'done',
    elapsed_ms: j.elapsed_ms,
    real_tool_count: j.real_tool_count,
    schema_bytes: j.schema_bytes,
    exact_tokens: j.exact_tokens,
    tokenizer: j.tokenizer,
    approx_tokens: j.exact_tokens,
    error: null,
  };

  const sample = {
    slug,
    repo: j.repo,
    first_probed_at: prev?.first_probed_at ?? now,
    probed_at: now,
    probe_count: (prev?.probe_count ?? 0) + 1,
    ok: true,
    phase: 'done',
    elapsed_ms: j.elapsed_ms,
    real_tool_count: j.real_tool_count,
    real_tool_names: j.real_tool_names ?? [],
    schema_bytes: j.schema_bytes,
    exact_tokens: j.exact_tokens,
    tokenizer: j.tokenizer,
    approx_tokens: j.exact_tokens,
    readme_tool_count: prev?.readme_tool_count ?? null,
    used_placeholder_env: j._env ? j._env.split(',').map((x) => x.split('=')[0]) : null,
    command: `${j._cmd}  [cloud]`,
    error: null,
    stderr: '',
    history: [...(prev?.history ?? []), snap].slice(-12),
  };

  fs.writeFileSync(file, JSON.stringify(sample, null, 2));
}

console.log(`\n云端重测完成 ${lines.length}/${TARGETS.length}，已落盘`);
