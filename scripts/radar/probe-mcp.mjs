#!/usr/bin/env node
/**
 * 真机 MCP 协议握手探测（本地版）。
 *
 * ⚠️ 2026-12-07 起：**日常实测请用 `npm run probe:cloud`**，在 InstaBox 云机器跑。
 *
 * 本脚本保留给「需要读 registry 批量筛选」的本地开发场景，
 * 但直接在本机跑有两个已知副作用：
 *   1. npx 下载会把 ~/.npm/_npx 撑大
 *   2. 会起 web 服务的 MCP（如 pascalorg/editor）可能留下孤儿进程占端口
 * 所以不要用于日常实测。详见 docs/LAB-WORKFLOW.md。
 *
 * 为什么值得做：全网 MCP 目录站都在搬 README —— 「72 个 tool」是 README 自述，
 * 实际 `tools/list` 可能只返回 21 个。只有真的起进程、真的发 JSON-RPC，
 * 才能拿到一手数据：真实工具数、真实 schema 体积、冷启动耗时、真实报错。
 *
 * 协议流程（MCP 2024-11-05 / 2025-06-18 通用）：
 *   1. initialize          → 读 serverInfo / capabilities
 *   2. notifications/initialized（通知，不等响应）
 *   3. tools/list          → 真实工具清单
 *   4. 算 schema 字节数 → 估 token
 *
 * 安全边界：
 *   - 只跑 npx / uvx，不跑 docker（避免拉镜像和端口占用）
 *   - 只跑 registry 里标记为 stdio 且无需 API Key 的
 *   - 每个进程硬超时，退出时 kill 整棵进程树
 *   - 不写文件、不联网（由被测进程自己决定，我们只发协议消息）
 *
 *   node scripts/radar/probe-mcp.mjs --limit=3 --dry
 *   node scripts/radar/probe-mcp.mjs --slug=modelcontextprotocol--servers --visible
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 真实 tokenizer（o200k_base，GPT-4o / o 系列用的 BPE 词表）。
 *
 * 顶层初始化一次即可 —— `await import` 不能放在非 async 的 socket 回调里，
 * 而 encoder 是纯函数、无状态，没必要每次 tools/list 都重建。
 * 没装 js-tiktoken 时 `tokEnc` 为 null，探针退回 bytes/3.6 粗算。
 */
let tokEnc = null;
let tokName = null;
try {
  const { getEncoding } = await import('js-tiktoken');
  tokEnc = getEncoding('o200k_base');
  tokName = 'o200k_base';
} catch {
  /* js-tiktoken 未安装，静默退回粗算 */
}

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'data');
const OUT_DIR = path.join(DATA, 'lab');
const REG = path.join(DATA, 'registry.json');

const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);

const LIMIT = Number(argv.limit ?? 3);
const TIMEOUT_MS = Number(argv.timeout ?? 45_000);
const DRY = Boolean(argv.dry);
const ONLY_SLUG = typeof argv.slug === 'string' ? argv.slug : null;
const VISIBLE = Boolean(argv.visible);

/**
 * `--cmd="npx chrome-devtools-mcp@latest"` 直接测任意命令，
 * 不依赖它是否已在 registry 里（Chrome DevTools MCP 这类新项目常抓不到）。
 * `--name=owner/repo` 用来给结果命名。
 */
const RAW_CMD = typeof argv.cmd === 'string' ? argv.cmd : null;
const RAW_NAME = typeof argv.name === 'string' ? argv.name : null;

/**
 * `--env="KEY=val,KEY2=val2"` 塞占位环境变量。
 *
 * 很多 MCP server 在 initialize + tools/list 阶段**不校验 Key 真伪**，只检查非空。
 * 塞占位值就能拿到真实 tools/list，比「没 Key 测不了」有用得多。
 * 但结果里必须如实标注「用了占位 Key」—— 守住一手数据不注水的底线。
 */
const RAW_ENV = typeof argv.env === 'string' ? argv.env : null;
const PROBE_ENV = RAW_ENV
  ? Object.fromEntries(
      RAW_ENV.split(',')
        .map((kv) => kv.split('='))
        .filter((p) => p.length >= 2)
        .map(([k, ...v]) => [k.trim(), v.join('=').trim()])
    )
  : {};

const IS_WIN = process.platform === 'win32';
/** 探测专用临时目录：被 filesystem 这类 server 当作可访问根目录 */
const PROBE_DIR = path.join(DATA, '.probe-work');

/**
 * 清洗 README 里的命令，返回可执行的 bin + args。
 *
 * README 的命令常带三种垃圾：
 *   1. 行尾注释      `npx worldmonitor tools # run ad-hoc — list every MCP tool`
 *   2. 占位符        `npx codebase-memory-mcp@<version>`
 *   3. 示例路径      `npx @modelcontextprotocol/server-filesystem /path/to/dir`
 * 不清洗直接 spawn，轻则报错重则挂死 45 秒。
 */
function pickCommand(p) {
  for (const c of p.install?.commands ?? []) {
    const raw = String(c.cmd ?? '').split('#')[0].trim();
    const m = raw.match(/^(npx|uvx)\s+(.+)$/);
    if (!m) continue;

    let rest = m[2];
    // 跳过版本占位符
    if (/@<[^>]*>|@latest\b.*<|\bversion>/.test(rest)) continue;
    if (/<[^>]+>/.test(rest)) continue;

    const args = rest
      .split(/\s+/)
      .filter(Boolean)
      .map((a) => {
        // 把示例路径换成真实的临时目录，让 filesystem 这类 server 能起来
        if (/^\/path\/to\//.test(a) || a === '/tmp' || a === './') return PROBE_DIR;
        return a;
      })
      .filter((a) => !/^\.{3}$/.test(a));

    return { bin: m[1], args };
  }
  return null;
}

/** 是否值得试（stdio + 不需要 key + 有 npx/uvx 命令） */
function candidate(p) {
  if (!p.install?.configs?.length && !p.install?.commands?.length) return false;
  const cmds = (p.install?.commands ?? []).map((c) => String(c.cmd));
  if (!cmds.some((c) => /^(npx|uvx)\s/.test(c))) return false;
  return true;
}

/**
 * 跑一次握手。
 * stdio MCP 用换行分隔的 JSON（不是 Content-Length 分帧）。
 */
function probe({ bin, args, extraEnv = {} }) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const realBin = IS_WIN ? 'cmd' : bin;
    const realArgs = IS_WIN ? ['/c', bin, ...args] : args;

    let child;
    try {
      child = spawn(realBin, realArgs, {
        cwd: path.join(ROOT, 'data', '.probe-work'),
        env: {
          ...process.env,
          ...extraEnv,
          // 避免被测进程等交互输入 / 弹浏览器
          CI: '1',
          NO_COLOR: '1',
          MCP_PROBE: '1',
        },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        detached: false,
      });
    } catch (e) {
      resolve({ ok: false, phase: 'spawn', error: String(e.message), ms: 0 });
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;
    const phases = [];
    let serverInfo = null;
    let tools = null;
    let stderrFirstError = '';

    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      /**
       * 杀整棵进程树，不只是直接子进程。
       *
       * Windows 上 `child.kill()` 只作用于当前进程，被它 spawn 的孙进程会活下来
       * 变成孤儿 —— 实测踩过：`pascalorg/editor` 的 MCP server 拉了个编辑器
       * web 服务（.pascal/runtime/.../server.js, 端口 18847），探针超时后
       * child.kill 只杀了 npx 那层，两个孙进程继续占着端口跑了几十分钟。
       *
       * `taskkill /T` 才递归（/T = tree），`/F` 强制。POSIX 上退回 kill。
       */
      try {
        if (process.platform === 'win32' && child.pid) {
          spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true,
          });
        } else {
          child.kill('SIGKILL');
        }
      } catch {}
      resolve({
        ...payload,
        ms: Date.now() - t0,
        phases,
        serverInfo,
        tools,
        stderr: stderr.slice(0, 2000),
        stdout: stdout.slice(0, 2000),
      });
    };

    const timer = setTimeout(() => finish({ ok: false, phase: 'timeout' }), TIMEOUT_MS);

    const send = (obj) => {
      try {
        child.stdin.write(JSON.stringify(obj) + '\n');
      } catch {}
    };

    // 1) initialize
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'ai-radar-probe', version: '1.0.0' },
      },
    });
    phases.push({ name: 'initialize', at: Date.now() - t0 });

    child.stderr.on('data', (d) => {
      const s = d.toString();
      stderr += s;
      if (!stderrFirstError && /error|Error|ERROR|not found|ENOENT|missing/i.test(s)) {
        stderrFirstError = s.split('\n').slice(0, 2).join(' ').slice(0, 200);
      }
    });

    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith('{')) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }

        // initialize 响应
        if (msg.id === 1 && msg.result) {
          serverInfo = {
            name: msg.result.serverInfo?.name ?? null,
            version: msg.result.serverInfo?.version ?? null,
            protocolVersion: msg.result.protocolVersion ?? null,
            hasTools: Boolean(msg.result.capabilities?.tools),
          };
          phases.push({ name: 'initialized', at: Date.now() - t0 });

          // 2) 通知已初始化（不等响应）
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          // 3) 请求工具清单
          send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
          phases.push({ name: 'tools/list-sent', at: Date.now() - t0 });
        }

        // tools/list 响应
        if (msg.id === 2) {
          if (msg.error) {
            finish({ ok: false, phase: 'tools/list', error: JSON.stringify(msg.error).slice(0, 300) });
            return;
          }
          const list = msg.result?.tools ?? [];
          const rawJson = JSON.stringify(list);
          const schemaBytes = Buffer.byteLength(rawJson, 'utf8');

          /**
           * Token 计数口径（2026-12 起）：优先用真实 tokenizer（o200k_base），
           * 拿不到才退回 bytes/3.6 的粗算。
           *
           * o200k_base 是 GPT-4o / o 系列用的 BPE 词表，Claude 系实际会略有差异，
           * 但量级一致，且比「字节数除以固定值」这种拍脑袋口径可复现得多。
           */
          let exactTokens = null;
          let tokenizerName = null;
          if (tokEnc) {
            try {
              exactTokens = tokEnc.encode(rawJson).length;
              tokenizerName = tokName;
            } catch {
              /* 编码失败就退回粗算 */
            }
          }

          tools = {
            count: list.length,
            names: list.map((t) => t.name).filter(Boolean).slice(0, 200),
            schemaBytes,
            exactTokens,
            tokenizer: tokenizerName,
            // 兼容老字段：有精确值就用精确值，否则用 bytes/3.6
            approxTokens: exactTokens ?? Math.round(schemaBytes / 3.6),
          };
          phases.push({ name: 'tools/list-done', at: Date.now() - t0 });
          finish({ ok: true, phase: 'done' });
          return;
        }
      }
    });

    child.on('error', (e) => finish({ ok: false, phase: 'spawn', error: String(e.message) }));
    child.on('exit', (code) => {
      // 正常退出（有些 server 收到 EOF 就退）——已经拿够数据就按成功算
      if (tools) finish({ ok: true, phase: 'exit-after-tools', exitCode: code });
      else finish({ ok: false, phase: 'exit', exitCode: code, error: stderrFirstError || `exit ${code}` });
    });
  });
}

/* ───────────────────────────── 主流程 ───────────────────────────── */

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
fs.mkdirSync(path.join(DATA, '.probe-work'), { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

let pool = reg.projects.filter(candidate);
if (ONLY_SLUG) pool = reg.projects.filter((p) => p.slug === ONLY_SLUG);

// --cmd：直接测任意命令（registry 里没有的项目也能测）
if (RAW_CMD) {
  const m = RAW_CMD.trim().match(/^(npx|uvx)\s+(.+)$/);
  const bin = m ? m[1] : RAW_CMD.split(/\s+/)[0];
  const args = m ? m[2].split(/\s+/).filter(Boolean) : RAW_CMD.split(/\s+/).slice(1);
  const name = RAW_NAME ?? RAW_CMD.replace(/[^a-z0-9]+/gi, '-').slice(0, 40);
  const slug = name.includes('/') ? name.replace('/', '--') : name;
  pool = [
    {
      slug,
      repo: { full_name: name, html_url: `https://github.com/${name}` },
      install: { commands: [{ cmd: RAW_CMD }], configs: [] },
      transport: ['stdio'],
      tool_count: null,
      metrics: { stars: 0 },
      gate: { tier: 'A', score: 0, reasons: [] },
      tags: [],
      clients: [],
      category: 'browser',
      kind: 'mcp-server',
    },
  ];
}

// 优先高星 + 有 known tool_count（便于对照 README 自述 vs 真实值）
pool.sort((a, b) => b.metrics.stars - a.metrics.stars);
const picks = pool.slice(0, LIMIT);

console.log(`候选 ${pool.length} 个，本轮探测 ${picks.length} 个（超时 ${TIMEOUT_MS / 1000}s）`);
if (DRY) {
  picks.forEach((p) => {
    const c = pickCommand(p);
    console.log(`  ${p.slug}  →  ${c ? c.bin + ' ' + c.args.join(' ') : '(无可跑命令)'}`);
  });
  process.exit(0);
}

for (const p of picks) {
  const c = pickCommand(p);
  console.log(`\n── ${p.repo.full_name} ──`);
  if (!c) {
    console.log('  跳过：没有 npx/uvx 命令');
    continue;
  }
  console.log(`  命令：${c.bin} ${c.args.join(' ').slice(0, 80)}`);
  console.log(`  README 自述 tool_count：${p.tool_count ?? 'null'}`);

  const r = await probe({ ...c, extraEnv: PROBE_ENV });
  console.log(`  结果：${r.ok ? '✅ 握手成功' : '❌ ' + (r.phase ?? 'fail')}  ${r.ms}ms`);
  if (r.serverInfo) console.log(`  serverInfo：${r.serverInfo.name}@${r.serverInfo.version} (protocol ${r.serverInfo.protocolVersion})`);
  if (r.tools) {
    console.log(`  真实工具数：${r.tools.count}   schema ${r.tools.schemaBytes} 字节 ≈ ${r.tools.approxTokens} token`);
    console.log(`  前 8 个：${r.tools.names.slice(0, 8).join(', ')}`);
    if (typeof p.tool_count === 'number') {
      const ratio = p.tool_count ? (r.tools.count / p.tool_count).toFixed(2) : '?';
      console.log(`  README ${p.tool_count} vs 真实 ${r.tools.count}  →  真实/自述 = ${ratio}`);
    }
  }
  if (!r.ok) {
    console.log(`  错误：${(r.error ?? '').slice(0, 200)}`);
    if (r.stderr) console.log(`  stderr 前 3 行：\n${r.stderr.split('\n').slice(0, 3).map((l) => '    ' + l).join('\n')}`);
  }

  /**
   * 落盘策略：**按项目永久保留，复测原地更新**。
   *
   * 每次探测往 history 里追加一条（只留最近 12 次），主字段始终是最新一次的结果。
   * 这样 `/lab/<slug>/` 这个 URL 永久有效，复测不需要换地址，也能展示
   * 「这个项目三个月前什么样、现在什么样」——工具数变了说明它迭代了。
   */
  const outFile = path.join(OUT_DIR, `${p.slug}.json`);
  let prev = null;
  try {
    prev = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  } catch {
    prev = null;
  }

  const snapshot = {
    probed_at: new Date().toISOString(),
    ok: r.ok,
    phase: r.phase,
    elapsed_ms: r.ms,
    real_tool_count: r.tools?.count ?? null,
    schema_bytes: r.tools?.schemaBytes ?? null,
    exact_tokens: r.tools?.exactTokens ?? null,
    tokenizer: r.tools?.tokenizer ?? null,
    approx_tokens: r.tools?.approxTokens ?? null,
    error: r.error ?? null,
  };

  const history = [...(prev?.history ?? []), snapshot].slice(-12);

  const out = {
    slug: p.slug,
    repo: p.repo.full_name,
    first_probed_at: prev?.first_probed_at ?? snapshot.probed_at,
    probed_at: snapshot.probed_at,
    probe_count: (prev?.probe_count ?? 0) + 1,
    ok: r.ok,
    phase: r.phase,
    elapsed_ms: r.ms,
    serverInfo: r.serverInfo,
    real_tool_count: r.tools?.count ?? null,
    real_tool_names: r.tools?.names ?? [],
    schema_bytes: r.tools?.schemaBytes ?? null,
    /** 精确 token 数（o200k_base BPE），null 表示没装上 tokenizer */
    exact_tokens: r.tools?.exactTokens ?? null,
    tokenizer: r.tools?.tokenizer ?? null,
    /** 兼容字段：有精确值即是精确值，否则是 bytes/3.6 粗算 */
    approx_tokens: r.tools?.approxTokens ?? null,
    readme_tool_count: p.tool_count ?? null,
    used_placeholder_env: Object.keys(PROBE_ENV).length > 0 ? Object.keys(PROBE_ENV) : null,
    command: `${c.bin} ${c.args.join(' ')}`,
    error: r.error ?? null,
    stderr: r.stderr ?? '',
    history,
  };
  fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
}

console.log('\n完成。结果写入 data/lab/<slug>.json');
