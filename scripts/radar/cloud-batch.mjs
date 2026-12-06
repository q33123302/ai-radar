/**
 * 云端批量 MCP 实测 —— 一次性测完 20 个热门 server。
 *
 * 与 probe-standalone.mjs 的区别：这个跑在云机器上，装了 js-tiktoken，
 * 用 o200k_base 真实 BPE 计数，不靠 bytes/3.6 估算。
 *
 * 用法（云机器上）：
 *   npm i js-tiktoken
 *   node batch.mjs > result.json
 */

import { spawn } from 'node:child_process';

let enc = null;
try {
  const { getEncoding } = await import('js-tiktoken');
  enc = getEncoding('o200k_base');
} catch (e) {
  console.error('js-tiktoken 未安装，无法精确计数');
  process.exit(1);
}

/**
 * 目标清单。无 Key 直接跑的排前面；需要 Key 的给占位值，
 * 服务端若强制校验就如实记为失败，不编数据。
 */
const TARGETS = [
  // 官方基础
  ['modelcontextprotocol/server-fetch', 'npx -y @modelcontextprotocol/server-fetch', []],
  ['modelcontextprotocol/server-git', 'npx -y @modelcontextprotocol/server-git', []],
  ['modelcontextprotocol/server-everything', 'npx -y @modelcontextprotocol/server-everything', []],
  ['modelcontextprotocol/server-sqlite', 'npx -y @modelcontextprotocol/server-sqlite', []],
  ['modelcontextprotocol/server-brave-search', 'npx -y @modelcontextprotocol/server-brave-search', ['BRAVE_API_KEY=placeholder']],

  // 浏览器 / 搜索
  ['modelcontextprotocol/server-puppeteer', 'npx -y @modelcontextprotocol/server-puppeteer', []],
  ['exa-labs/exa-mcp-server', 'npx -y exa-mcp-server', ['EXA_API_KEY=placeholder']],
  ['tavily-ai/tavily-mcp', 'npx -y tavily-mcp', ['TAVILY_API_KEY=placeholder']],
  ['apify/apify-mcp-server', 'npx -y @apify/actors-mcp-server', ['APIFY_TOKEN=placeholder']],

  // 开发与云
  ['getsentry/sentry-mcp', 'npx -y @sentry/mcp-server', ['SENTRY_ACCESS_TOKEN=placeholder']],
  ['linear/linear-mcp', 'npx -y mcp-remote https://mcp.linear.app/sse', []],
  ['GLips/figma-context-mcp', 'npx -y figma-developer-mcp', ['FIGMA_API_KEY=placeholder']],
  ['cloudflare/mcp-server-cloudflare', 'npx -y mcp-server-cloudflare', []],
  ['docker/mcp-server', 'npx -y @docker/mcp-server', []],
  ['stripe/agent-toolkit', 'npx -y @stripe/agent-toolkit', ['STRIPE_SECRET_KEY=sk_test_placeholder']],

  // 数据库与知识库
  ['mongodb-js/mongodb-mcp-server', 'npx -y mongodb-mcp-server', ['MDB_MCP_CONNECTION_STRING=mongodb://localhost:27017']],
  ['redis/mcp-redis', 'npx -y @redis/mcp-redis', []],
  ['qdrant/mcp-server-qdrant', 'npx -y mcp-server-qdrant', ['QDRANT_URL=http://localhost:6333']],
  ['slack/mcp-server', 'npx -y @modelcontextprotocol/server-slack', ['SLACK_BOT_TOKEN=xoxb-placeholder', 'SLACK_TEAM_ID=T000']],
  ['MarkusPfundstein/mcp-obsidian', 'uvx mcp-obsidian', ['OBSIDIAN_API_KEY=placeholder']],
];

const TIMEOUT = 45_000;

/**
 * 杀整棵进程树。
 *
 * Windows 用 taskkill /T；Linux 没有 taskkill，靠「spawn 时 detached:true
 * 让子进程成为进程组 leader」+ 负 PID 杀整组。
 * 这一步不做干净，会留下占端口的孤儿（pascal 那次就是）。
 */
function killTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      }).on('error', () => {});
    } else {
      // 负 PID = 整个进程组（要求 spawn 时 detached:true）
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {}
  }
}

function probeOne(name, cmd, envPairs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const [bin, ...args] = cmd.split(/\s+/);
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME ?? '/root',
      CI: '1',
      NO_COLOR: '1',
      MCP_PROBE: '1',
    };
    for (const p of envPairs) {
      const [k, ...rest] = p.split('=');
      env[k] = rest.join('=');
    }

    let child;
    try {
      child = spawn(bin, args, {
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        // Linux 上必须 detached 才能用负 PID 杀整个进程组
        detached: process.platform !== 'win32',
      });
    } catch (e) {
      resolve({ name, ok: false, phase: 'spawn', error: String(e.message), ms: 0 });
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;
    let nextId = 1;
    const send = (obj) => {
      try {
        child.stdin.write(JSON.stringify(obj) + '\n');
      } catch {}
    };

    const done = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      killTree(child);
      resolve({ ...payload, ms: Date.now() - t0 });
    };

    const timer = setTimeout(() => done({ name, ok: false, phase: 'timeout', error: 'timeout' }), TIMEOUT);

    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.stdout.on('data', (d) => {
      stdout += d.toString();
      const lines = stdout.split('\n');
      stdout = lines.pop() ?? '';
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('{')) continue;
        let msg;
        try {
          msg = JSON.parse(s);
        } catch {
          continue;
        }

        if (msg.id === 1 && msg.result) {
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          send({ jsonrpc: '2.0', id: nextId++, method: 'tools/list', params: {} });
          continue;
        }

        if (msg.id === 2) {
          if (msg.error) {
            done({ name, ok: false, phase: 'tools/list', error: JSON.stringify(msg.error).slice(0, 200), stderr: stderr.slice(0, 500) });
            return;
          }
          const list = msg.result?.tools ?? [];
          const raw = JSON.stringify(list);
          let exact = null;
          try {
            exact = enc.encode(raw).length;
          } catch {}
          done({
            name,
            ok: true,
            phase: 'done',
            real_tool_count: list.length,
            real_tool_names: list.map((t) => t.name).filter(Boolean).slice(0, 200),
            schema_bytes: Buffer.byteLength(raw, 'utf8'),
            exact_tokens: exact,
            tokenizer: 'o200k_base',
            stderr: stderr.slice(0, 300),
          });
        }
      }
    });

    child.on('error', (e) => done({ name, ok: false, phase: 'spawn', error: String(e.message) }));
    child.on('exit', (code) => {
      if (!settled) done({ name, ok: false, phase: 'exit', error: `exit ${code}`, stderr: stderr.slice(0, 500) });
    });

    // 握手
    send({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'ai-radar-probe', version: '1.0.0' },
      },
    });
  });
}

import fs from 'node:fs';

/**
 * 逐条落盘。上一次批测卡在 figma 时结果全在内存里丢了 ——
 * 已测到的 7 个（含 sentry 79 tools / 70k tok）白跑一遍。
 * 现在每条结果立即 append，中断也能保住已有数据。
 */
const OUT = '/data/batch/results.jsonl';
try {
  fs.writeFileSync(OUT, '');
} catch {}

const results = [];
for (const [name, cmd, env] of TARGETS) {
  process.stderr.write(`→ ${name}\n`);
  let r;
  try {
    r = await probeOne(name, cmd, env);
  } catch (e) {
    // 任何未预料的异常都不能中断整批，记一条失败继续下一个
    r = { name, ok: false, phase: 'exception', error: String(e.message).slice(0, 200), ms: 0 };
  }
  results.push(r);
  try {
    fs.appendFileSync(OUT, JSON.stringify(r) + '\n');
  } catch {}
  process.stderr.write(
    r.ok
      ? `  ✓ ${r.real_tool_count} tools / ${r.exact_tokens} tok / ${r.ms}ms\n`
      : `  ✗ ${r.phase}: ${String(r.error).slice(0, 70)}\n`
  );
  // 每个之间留 1.5s，让上一步的进程树真正死掉、端口释放
  await new Promise((res) => setTimeout(res, 1500));
}

process.stdout.write(JSON.stringify(results, null, 2));
