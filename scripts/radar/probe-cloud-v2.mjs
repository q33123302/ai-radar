/**
 * 云端单项目 MCP 实测（v2）—— 除工具名外，还存 description 和参数信息。
 *
 * v1 只存了 `real_tool_names`，导致 /lab/<slug>/ 页只能列出光秃秃的工具名，
 * 全文 300 字左右，是典型的薄内容页。
 *
 * v2 存 `real_tool_details`：
 *   { name, description, params: [{name, type, required}], propCount, requiredCount }
 * 这样模板能渲染出「工具名 | 作用 | 参数数 | 单工具 token」的速查表，
 * 一个 14 工具的 server 光这张表就有 400+ 字真实内容。
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MACHINE = 'm_agrc7yd6is2sph3yrz46h4rlmy';

const KEY = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').match(/^INSTABOX_API_KEY=(.+)$/m)?.[1]?.trim();
if (!KEY) {
  console.error('缺少 INSTABOX_API_KEY');
  process.exit(1);
}

const API = 'https://api.instabox.sh';
async function exec(cmd, timeout = 60) {
  const r = await fetch(`${API}/v1/machines/${MACHINE}/exec`, {
    method: 'POST',
    headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd, timeout }),
  });
  if (!r.ok) throw new Error(`exec ${r.status}: ${await r.text()}`);
  return r.json();
}

/** v2 探针：多抓 description / inputSchema */
const PROBE_V2 = String.raw`
import { spawn } from 'node:child_process';
let enc = null, tokName = null;
try {
  const { getEncoding } = await import('js-tiktoken');
  enc = getEncoding('o200k_base');
  tokName = 'o200k_base';
} catch { console.error('js-tiktoken 未安装'); process.exit(1); }

const [repo, cmd, envArg] = process.argv.slice(2);
const TIMEOUT = 45000;

function killTree(child) {
  if (!child?.pid) return;
  try { process.kill(-child.pid, 'SIGKILL'); }
  catch { try { child.kill('SIGKILL'); } catch {} }
}

const env = { PATH: process.env.PATH, HOME: process.env.HOME ?? '/root', CI: '1', NO_COLOR: '1', MCP_PROBE: '1' };
if (envArg) for (const p of envArg.split(',')) { const [k, ...r] = p.split('='); env[k] = r.join('='); }

const [bin, ...binArgs] = cmd.split(/\s+/);
const t0 = Date.now();
let child;
try {
  child = spawn(bin, binArgs, { env, stdio: ['pipe','pipe','pipe'], detached: process.platform !== 'win32' });
} catch (e) { console.log(JSON.stringify({ repo, ok: false, phase: 'spawn', error: e.message })); process.exit(0); }

let out = '', err = '', settled = false, id = 1;
const send = (o) => { try { child.stdin.write(JSON.stringify(o) + '\n'); } catch {} };
const done = (payload) => {
  if (settled) return; settled = true; clearTimeout(timer); killTree(child);
  console.log(JSON.stringify({ repo, ...payload, elapsed_ms: Date.now() - t0 }));
  process.exit(0);
};
const timer = setTimeout(() => done({ ok: false, phase: 'timeout', error: 'timeout' }), TIMEOUT);

child.stderr.on('data', (d) => { err += d.toString(); });
child.stdout.on('data', (d) => {
  out += d.toString();
  const lines = out.split('\n'); out = lines.pop() ?? '';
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

      // 逐工具拆解：描述 + 参数 + 单工具 token
      const details = list.map((t) => {
        const schema = t.inputSchema ?? {};
        const props = schema.properties ?? {};
        const required = Array.isArray(schema.required) ? schema.required : [];
        const params = Object.entries(props).map(([pn, pv]) => ({
          name: pn,
          type: pv?.type ?? (pv?.anyOf ? 'anyOf' : 'unknown'),
          required: required.includes(pn),
          desc: typeof pv?.description === 'string' ? pv.description.slice(0, 120) : null,
        }));
        // 单工具 token：只编码这一个工具的 JSON
        let toolTok = null;
        try { toolTok = enc.encode(JSON.stringify(t)).length; } catch {}
        return {
          name: t.name,
          description: typeof t.description === 'string' ? t.description.replace(/\s+/g, ' ').trim().slice(0, 400) : '',
          propCount: params.length,
          requiredCount: params.filter((x) => x.required).length,
          params,
          tokens: toolTok,
        };
      });

      return done({
        ok: true, phase: 'done',
        real_tool_count: list.length,
        real_tool_names: list.map((t) => t.name).filter(Boolean),
        real_tool_details: details,
        schema_bytes: Buffer.byteLength(raw, 'utf8'),
        exact_tokens: exact, tokenizer: tokName,
        server_info: m.result?.serverInfo ?? null,
      });
    }
  }
});
child.on('error', (e) => done({ ok: false, phase: 'spawn', error: e.message }));
child.on('exit', (c) => { if (!settled) done({ ok: false, phase: 'exit', error: 'exit ' + c }); });

send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
  protocolVersion: '2025-06-18', capabilities: {},
  clientInfo: { name: 'ai-radar-probe', version: '2.0.0' },
}});
`;

async function main() {
  // 上传 v2 探针
  const b64 = Buffer.from(PROBE_V2, 'utf8').toString('base64');
  await exec(`mkdir -p /data/batch && echo '${b64}' | base64 -d > /data/batch/v2.mjs && wc -c /data/batch/v2.mjs`, 30);
  console.log('v2 探针已上传\n');

  // 需要重测的目标（全部 24 个成功的 + sqlite）
  const TARGETS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'radar', 'reprobe-targets.json'), 'utf8'));

  const results = [];
  for (const t of TARGETS) {
    process.stdout.write(`  ${t.repo.padEnd(46)}`);
    try {
      const r = await exec(
        `cd /data/batch && node v2.mjs ${JSON.stringify(t.repo)} ${JSON.stringify(t.cmd)} ${JSON.stringify(t.env ?? '')} 2>&1 | tail -1`,
        120
      );
      const line = (r.stdout ?? '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
      if (!line) {
        console.log('✗ 无输出');
        continue;
      }
      const j = JSON.parse(line);
      if (j.ok) {
        console.log(`✓ ${String(j.exact_tokens).padStart(6)} tok  ${String(j.real_tool_count).padStart(2)} tools  ${j.real_tool_details?.length ?? 0} 详情`);
        results.push({ ...t, ...j });
      } else {
        console.log(`✗ ${j.phase}`);
      }
    } catch (e) {
      console.log(`✗ ${e.message.slice(0, 40)}`);
    }
    await new Promise((rr) => setTimeout(rr, 1000));
  }

  // 落盘
  const now = new Date().toISOString();
  for (const j of results) {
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

    fs.writeFileSync(
      file,
      JSON.stringify(
        {
          slug,
          repo: j.repo,
          first_probed_at: prev?.first_probed_at ?? now,
          probed_at: now,
          probe_count: (prev?.probe_count ?? 0) + 1,
          ok: true,
          phase: 'done',
          elapsed_ms: j.elapsed_ms,
          real_tool_count: j.real_tool_count,
          real_tool_names: j.real_tool_names,
          real_tool_details: j.real_tool_details,
          server_info: j.server_info,
          schema_bytes: j.schema_bytes,
          exact_tokens: j.exact_tokens,
          tokenizer: j.tokenizer,
          approx_tokens: j.exact_tokens,
          readme_tool_count: prev?.readme_tool_count ?? null,
          used_placeholder_env: j.env ? j.env.split(',').map((x) => x.split('=')[0]) : null,
          command: `${j.cmd}  [cloud]`,
          error: null,
          stderr: '',
          notes: prev?.notes ?? null,
          history: [...(prev?.history ?? []), snap].slice(-12),
        },
        null,
        2
      )
    );
  }

  console.log(`\n写入 ${results.length} 个（含 real_tool_details）`);
  const totalTools = results.reduce((n, j) => n + (j.real_tool_details?.length ?? 0), 0);
  console.log(`累计工具详情 ${totalTools} 条`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
