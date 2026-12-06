#!/usr/bin/env node
/**
 * 独立探针：单文件、零依赖，拷到任意机器就能跑。
 *
 * 用途：在 Linux / macOS 上补测，验证本机（Windows）测不到的专有问题，
 * 以及拿干净环境的冷启动基线。
 *
 * 与主仓库 probe-mcp.mjs 的区别：
 *   - 不读 registry，不写仓库路径，纯命令直测
 *   - 输出统一 JSON 到 stdout，方便回传后合并
 *   - 结果里带 platform / arch / node 版本，合并时必须区分环境
 *
 * 用法：
 *   node probe-standalone.mjs npx -y @modelcontextprotocol/server-memory
 *   node probe-standalone.mjs --env=GITHUB_PERSONAL_ACCESS_TOKEN=dummy npx -y @modelcontextprotocol/server-github
 *   node probe-standalone.mjs --batch          # 跑内置清单
 *   node probe-standalone.mjs --diagnose       # 只查环境（npx/node/docker/网络）
 */

import { spawn } from 'node:child_process';

const argv = process.argv.slice(2);
const BATCH = argv.includes('--batch');
const DIAGNOSE = argv.includes('--diagnose');
const TIMEOUT = Number((argv.find((a) => a.startsWith('--timeout=')) ?? '').split('=')[1] ?? 90000);
const ENV_ARG = argv.find((a) => a.startsWith('--env='));
const EXTRA_ENV = ENV_ARG
  ? Object.fromEntries(
      ENV_ARG.slice(6)
        .split(',')
        .map((kv) => kv.split('='))
        .filter((p) => p.length >= 2)
        .map(([k, ...v]) => [k, v.join('=')])
    )
  : {};

const PLATFORM_INFO = {
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  cpus: (await import('node:os')).cpus().length,
  totalmem_gb: Math.round((await import('node:os')).totalmem() / 1e9),
};

/* ── 环境诊断 ── */
async function diagnose() {
  const { execSync } = await import('node:child_process');
  const run = (cmd) => {
    try {
      return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0];
    } catch {
      return null;
    }
  };
  return {
    ...PLATFORM_INFO,
    npx: run('npx --version'),
    npm: run('npm --version'),
    docker: run('docker --version'),
    uvx: run('uvx --version'),
    nvm: run('bash -lc "nvm --version" 2>/dev/null') ?? (process.env.NVM_DIR ? 'NVM_DIR set' : null),
    shell_path: process.env.PATH?.split(process.platform === 'win32' ? ';' : ':').slice(0, 3),
  };
}

/* ── 单次探测 ── */
function probe(bin, args) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const IS_WIN = process.platform === 'win32';
    const realBin = IS_WIN ? 'cmd' : bin;
    const realArgs = IS_WIN ? ['/c', bin, ...args] : args;

    let child;
    try {
      child = spawn(realBin, realArgs, {
        env: { ...process.env, ...EXTRA_ENV, CI: '1', NO_COLOR: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      resolve({ ok: false, phase: 'spawn', error: e.message, ms: 0 });
      return;
    }

    let buf = '';
    let stderr = '';
    let settled = false;
    let serverInfo = null;
    let tools = null;

    const done = (p) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill('SIGKILL');
      } catch {}
      resolve({ ...p, ms: Date.now() - t0, serverInfo, tools, stderr: stderr.slice(0, 800) });
    };
    const timer = setTimeout(() => done({ ok: false, phase: 'timeout' }), TIMEOUT);

    const send = (o) => {
      try {
        child.stdin.write(JSON.stringify(o) + '\n');
      } catch {}
    };

    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'standalone-probe', version: '1.0.0' },
      },
    });

    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        let m;
        try {
          m = JSON.parse(line);
        } catch {
          continue;
        }
        if (m.id === 1 && m.result) {
          serverInfo = {
            name: m.result.serverInfo?.name ?? null,
            version: m.result.serverInfo?.version ?? null,
            protocolVersion: m.result.protocolVersion ?? null,
          };
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
        }
        if (m.id === 2) {
          if (m.error) {
            done({ ok: false, phase: 'tools/list', error: JSON.stringify(m.error).slice(0, 200) });
            return;
          }
          const list = m.result?.tools ?? [];
          const bytes = Buffer.byteLength(JSON.stringify(list), 'utf8');
          tools = {
            count: list.length,
            names: list.map((t) => t.name).slice(0, 100),
            schema_bytes: bytes,
            approx_tokens: Math.round(bytes / 3.6),
          };
          done({ ok: true, phase: 'done' });
          return;
        }
      }
    });

    child.on('error', (e) => done({ ok: false, phase: 'spawn', error: e.message }));
    child.on('exit', (code) => {
      if (tools) done({ ok: true, phase: 'exit-after-tools', exitCode: code });
      else done({ ok: false, phase: 'exit', exitCode: code, error: `exit ${code}` });
    });
  });
}

/* ── 内置清单（与本机已测的 9 个成功项对照，验证跨平台一致性）── */
const BATCH_LIST = [
  { name: 'modelcontextprotocol/server-memory', cmd: 'npx -y @modelcontextprotocol/server-memory' },
  { name: 'modelcontextprotocol/server-sequential-thinking', cmd: 'npx -y @modelcontextprotocol/server-sequential-thinking' },
  { name: 'modelcontextprotocol/server-github', cmd: 'npx -y @modelcontextprotocol/server-github', env: 'GITHUB_PERSONAL_ACCESS_TOKEN=ghp_dummy_probe_only' },
  { name: 'microsoft/playwright-mcp', cmd: 'npx @playwright/mcp@latest' },
  { name: 'ChromeDevTools/chrome-devtools-mcp', cmd: 'npx chrome-devtools-mcp@latest' },
  { name: 'firecrawl/firecrawl-mcp-server', cmd: 'npx -y firecrawl-mcp' },
  { name: 'upstash/context7', cmd: 'npx -y @upstash/context7-mcp' },
];

/* ── 主流程 ── */
if (DIAGNOSE) {
  console.log(JSON.stringify(await diagnose(), null, 2));
  process.exit(0);
}

if (BATCH) {
  console.error(`批量模式：${BATCH_LIST.length} 个，环境 ${process.platform}/${process.arch} node ${process.version}`);
  const out = [];
  for (const t of BATCH_LIST) {
    const m = t.cmd.match(/^(npx|uvx)\s+(.+)$/);
    const bin = m ? m[1] : t.cmd.split(/\s+/)[0];
    const args = m ? m[2].split(/\s+/) : t.cmd.split(/\s+/).slice(1);
    process.stderr.write(`  ${t.name} … `);

    /**
     * 跑两次，取第二次的耗时。
     *
     * 第一次大半时间花在 npx 下载包（context7 在 Linux 上首次 1,770ms，
     * 其中下载占大头），那不是 MCP server 的启动成本。
     * 第二次包已在缓存里，测到的才是真实冷启动。
     * tools/token 两次必然一致，用第二次的即可。
     */
    const first = await probe(bin, args);
    const second = first.ok ? await probe(bin, args) : first;
    const r = second.ok ? { ...second, first_run_ms: first.ms } : second;

    console.error(
      r.ok
        ? `✅ ${r.tools?.count} tools / ${r.tools?.approx_tokens} tok / ${r.ms}ms (首次 ${first.ms}ms)`
        : `❌ ${r.phase}`
    );
    out.push({ name: t.name, cmd: t.cmd, ...r, ...PLATFORM_INFO });
  }
  console.log(JSON.stringify({ env: PLATFORM_INFO, probed_at: new Date().toISOString(), results: out }, null, 2));
  process.exit(0);
}

const rest = argv.filter((a) => !a.startsWith('--'));
if (rest.length === 0) {
  console.error('用法: node probe-standalone.mjs npx -y <package> [--env=K=V] [--timeout=90000]');
  console.error('      node probe-standalone.mjs --batch | --diagnose');
  process.exit(1);
}

const bin = rest[0];
const args = rest.slice(1);
const r = await probe(bin, args);
console.log(
  JSON.stringify(
    { cmd: rest.join(' '), ...r, used_placeholder_env: Object.keys(EXTRA_ENV), ...PLATFORM_INFO },
    null,
    2
  )
);
