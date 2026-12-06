/**
 * 云端单项目 MCP 实测 —— 日常「今天测 1 个」用这个。
 *
 * 原则（2026-12-07 定）：**实测一律上云，本机不跑**。
 * 理由：npx 下载吃本地磁盘、会起孤儿进程占端口（pascal 18847 那次）、网络比机房慢。
 *
 * 用法：
 *   node scripts/radar/probe-cloud.mjs <owner/repo> "<npx 命令>" [--env=K=V]
 *   node scripts/radar/probe-cloud.mjs microsoft/playwright-mcp "npx -y @playwright/mcp@latest --headless"
 *   node scripts/radar/probe-cloud.mjs firecrawl/firecrawl-mcp-server "npx -y firecrawl-mcp" --env=FIRECRAWL_API_KEY=placeholder
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MACHINE = 'm_agrc7yd6is2sph3yrz46h4rlmy';

const KEY = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').match(/^INSTABOX_API_KEY=(.+)$/m)?.[1]?.trim();
if (!KEY) {
  console.error('缺少 INSTABOX_API_KEY（.env.local）');
  process.exit(1);
}

const args = process.argv.slice(2);
const repo = args[0];
const cmd = args[1];
const envArg = args.find((a) => a.startsWith('--env='))?.slice(6);

if (!repo || !cmd) {
  console.error('用法: node scripts/radar/probe-cloud.mjs <owner/repo> "<command>" [--env=K=V]');
  process.exit(1);
}

const API = 'https://api.instabox.sh';
async function exec(command, timeout = 60) {
  const r = await fetch(`${API}/v1/machines/${MACHINE}/exec`, {
    method: 'POST',
    headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd: command, timeout }),
  });
  if (!r.ok) throw new Error(`exec ${r.status}: ${await r.text()}`);
  return r.json();
}

/**
 * 云端探针：单文件，自包含 tokenizer。
 * 不依赖 registry.json —— 只测你给的那一个。
 */
const PROBE = `
import { spawn, spawnSync } from 'node:child_process';
let enc = null, tokName = null;
try {
  const { getEncoding } = await import('js-tiktoken');
  enc = getEncoding('o200k_base');
  tokName = 'o200k_base';
} catch { console.error('js-tiktoken 未安装'); process.exit(1); }

const [repo, cmd, envArg] = process.argv.slice(2);
const TIMEOUT = 45_000;

function killTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).on('error', () => {});
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch { try { child.kill('SIGKILL'); } catch {} }
}

const env = { PATH: process.env.PATH, HOME: process.env.HOME ?? '/root', CI: '1', NO_COLOR: '1', MCP_PROBE: '1' };
if (envArg) for (const p of envArg.split(',')) { const [k, ...r] = p.split('='); env[k] = r.join('='); }

const [bin, ...binArgs] = cmd.split(/\\s+/);
const t0 = Date.now();
let child;
try {
  child = spawn(bin, binArgs, { env, stdio: ['pipe','pipe','pipe'], detached: process.platform !== 'win32' });
} catch (e) { console.log(JSON.stringify({ repo, ok: false, phase: 'spawn', error: e.message })); process.exit(0); }

let out = '', err = '', settled = false, id = 1;
const send = (o) => { try { child.stdin.write(JSON.stringify(o) + '\\n'); } catch {} };
const done = (payload) => {
  if (settled) return; settled = true; clearTimeout(timer); killTree(child);
  console.log(JSON.stringify({ repo, ...payload, elapsed_ms: Date.now() - t0 }));
  process.exit(0);
};
const timer = setTimeout(() => done({ ok: false, phase: 'timeout', error: 'timeout' }), TIMEOUT);

child.stderr.on('data', (d) => { err += d.toString(); });
child.stdout.on('data', (d) => {
  out += d.toString();
  const lines = out.split('\\n'); out = lines.pop() ?? '';
  for (const line of lines) {
    const s = line.trim(); if (!s.startsWith('{')) continue;
    let m; try { m = JSON.parse(s); } catch { continue; }
    if (m.id === 1 && m.result) {
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
      continue;
    }
    if (m.id === 2) {
      if (m.error) return done({ ok: false, phase: 'tools/list', error: JSON.stringify(m.error).slice(0, 200) });
      const list = m.result?.tools ?? [];
      const raw = JSON.stringify(list);
      let exact = null; try { exact = enc.encode(raw).length; } catch {}
      return done({
        ok: true, phase: 'done',
        real_tool_count: list.length,
        real_tool_names: list.map((t) => t.name).filter(Boolean).slice(0, 200),
        schema_bytes: Buffer.byteLength(raw, 'utf8'),
        exact_tokens: exact, tokenizer: tokName,
      });
    }
  }
});
child.on('error', (e) => done({ ok: false, phase: 'spawn', error: e.message }));
child.on('exit', (c) => { if (!settled) done({ ok: false, phase: 'exit', error: 'exit ' + c }); });

send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
  protocolVersion: '2025-06-18', capabilities: {},
  clientInfo: { name: 'ai-radar-probe', version: '1.0.0' },
}});
`;

console.log(`云端实测 ${repo}`);
console.log(`  命令: ${cmd}`);
if (envArg) console.log(`  环境: ${envArg}`);
console.log('');

// 准备环境（首次装 js-tiktoken，之后复用）
await exec('mkdir -p /data/batch && cd /data/batch && ([ -d node_modules/js-tiktoken ] || (npm init -y >/dev/null 2>&1 && npm i js-tiktoken >/dev/null 2>&1)) && echo ok', 240);

// 上传探针
const b64 = Buffer.from(PROBE, 'utf8').toString('base64');
await exec(`echo '${b64}' | base64 -d > /data/batch/one.mjs && wc -c /data/batch/one.mjs`, 30);

// 跑
console.log('探测中…');
const run = await exec(
  `cd /data/batch && node one.mjs ${JSON.stringify(repo)} ${JSON.stringify(cmd)} ${JSON.stringify(envArg ?? '')}`,
  120
);

const outLine = (run.stdout ?? '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
if (!outLine) {
  console.log('无输出');
  if (run.stderr) console.log('stderr:', run.stderr.slice(0, 500));
  process.exit(1);
}

const r = JSON.parse(outLine);
console.log('');

if (r.ok) {
  const per = Math.round(r.exact_tokens / Math.max(r.real_tool_count, 1));
  console.log(`✅ ${r.repo}`);
  console.log(`   工具数  ${r.real_tool_count}`);
  console.log(`   精确token  ${r.exact_tokens.toLocaleString()} (${r.tokenizer})`);
  console.log(`   schema  ${Math.round(r.schema_bytes / 1024)}KB · 单工具 ${per}`);
  console.log(`   耗时  ${r.elapsed_ms}ms`);

  // 落盘成与本地探针一致的格式
  const slug = r.repo.replace('/', '--').replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase();
  const now = new Date().toISOString();
  const sample = {
    slug,
    repo: r.repo,
    first_probed_at: now,
    probed_at: now,
    probe_count: 1,
    ok: true,
    phase: r.phase,
    elapsed_ms: r.elapsed_ms,
    real_tool_count: r.real_tool_count,
    real_tool_names: r.real_tool_names ?? [],
    schema_bytes: r.schema_bytes,
    exact_tokens: r.exact_tokens,
    tokenizer: r.tokenizer,
    approx_tokens: r.exact_tokens,
    readme_tool_count: null,
    used_placeholder_env: envArg ? envArg.split(',').map((x) => x.split('=')[0]) : null,
    command: cmd,
    error: null,
    stderr: '',
    history: [{
      probed_at: now, ok: true, phase: r.phase, elapsed_ms: r.elapsed_ms,
      real_tool_count: r.real_tool_count, schema_bytes: r.schema_bytes,
      exact_tokens: r.exact_tokens, tokenizer: r.tokenizer, approx_tokens: r.exact_tokens, error: null,
    }],
  };
  const file = path.join(ROOT, 'data/lab', `${slug}.json`);
  fs.writeFileSync(file, JSON.stringify(sample, null, 2));
  console.log(`\n已写入 ${path.relative(ROOT, file)}`);
  console.log('下一步：node scripts/radar/build-lab-json.mjs && npm run build');
} else {
  console.log(`❌ ${r.repo}  ${r.phase}`);
  console.log(`   ${String(r.error).slice(0, 300)}`);
  process.exit(1);
}
