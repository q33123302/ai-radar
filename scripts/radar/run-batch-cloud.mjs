/**
 * 把 cloud-batch.mjs 推到 InstaBox 云机器上跑，拉回结果。
 *
 * 为什么要上云：本地要装 20 个 MCP（每个 npx 下载几十 MB），
 * 云机器网络快、可以随时重置、不会把本地 node_modules 撑爆。
 *
 *   node scripts/radar/run-batch-cloud.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MACHINE = 'm_agrc7yd6is2sph3yrz46h4rlmy';

// 读 .env.local 的 key
const envText = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8');
const KEY = envText.match(/^INSTABOX_API_KEY=(.+)$/m)?.[1]?.trim();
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

/* 1) 上传脚本（base64 避免 shell 转义地狱） */
const local = path.join(ROOT, 'scripts/radar/cloud-batch.mjs');
const b64 = fs.readFileSync(local).toString('base64');
console.log(`上传 cloud-batch.mjs（${(fs.statSync(local).size / 1024).toFixed(1)} KB）…`);

const up = await exec(
  `mkdir -p /data/batch && echo '${b64}' | base64 -d > /data/batch/batch.mjs && wc -c /data/batch/batch.mjs`,
  60
);
console.log('  ' + (up.stdout ?? '').trim());

/* 2) 装 js-tiktoken */
console.log('安装 js-tiktoken…');
const inst = await exec('cd /data/batch && npm init -y >/dev/null 2>&1 && npm i js-tiktoken 2>&1 | tail -2', 180);
console.log('  ' + (inst.stdout ?? '').trim().replace(/\n/g, '\n  '));

/* 3) 跑批测（20 个 × 最长 45s ≈ 15 分钟，给足 timeout） */
console.log('\n开始批测 20 个 MCP（预计 15–25 分钟）…\n');
const run = await exec('cd /data/batch && timeout 1500 node batch.mjs > result.json 2> progress.log; echo "EXIT=$?"', 1600);

console.log('批测完成，进度日志：');
const log = await exec('cat /data/batch/progress.log 2>/dev/null | tail -60', 30);
console.log(log.stdout ?? '');

/* 4) 拉回结果：优先读逐条落盘的 jsonl（中断也不会丢） */
const gotLines = await exec('cat /data/batch/results.jsonl 2>/dev/null | base64 -w0', 60);
if (gotLines.stdout?.trim()) {
  const raw = Buffer.from(gotLines.stdout.trim(), 'base64').toString('utf8');
  const arr = raw
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  const outPath = path.join(ROOT, 'data/lab/cloud-batch.json');
  fs.writeFileSync(outPath, JSON.stringify(arr, null, 2));

  const ok = arr.filter((x) => x.ok);
  const fail = arr.filter((x) => !x.ok);
  console.log(`\n结果已保存: ${outPath}`);
  console.log(`成功 ${ok.length} / 失败 ${fail.length}\n`);
  ok.sort((a, b) => b.exact_tokens - a.exact_tokens);
  ok.forEach((x) =>
    console.log(
      `  ✓ ${String(x.exact_tokens).padStart(6)} tok  ${String(x.real_tool_count).padStart(3)} tools  ${String(Math.round(x.exact_tokens / Math.max(x.real_tool_count, 1))).padStart(4)}/tool  ${x.name}`
    )
  );
  fail.forEach((x) => console.log(`  ✗ ${x.name}  ${x.phase}: ${String(x.error).slice(0, 60)}`));
} else {
  console.log('未取到结果');
}
