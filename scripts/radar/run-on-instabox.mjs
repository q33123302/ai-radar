/**
 * 在 InstaBox Linux 机器上跑探测并取回结果。
 *
 * 流程：把本地 probe-standalone.mjs 用 base64 写进远程 /tmp，
 * 然后 exec 跑 --batch，把 stdout 的 JSON 抓回来。
 *
 *   node scripts/radar/run-on-instabox.mjs --diagnose
 *   node scripts/radar/run-on-instabox.mjs --batch
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const KEY = process.env.INSTABOX_API_KEY;
if (!KEY) {
  console.error('缺少 INSTABOX_API_KEY 环境变量');
  process.exit(1);
}

const MACHINE = process.env.INSTABOX_MACHINE ?? 'm_agrc7yd6is2sph3yrz46h4rlmy';
const BASE = 'https://api.instabox.sh/v1/machines';

async function exec(cmd, timeout = 300) {
  const r = await fetch(`${BASE}/${MACHINE}/exec`, {
    method: 'POST',
    headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd, timeout }),
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, stdout: j.stdout ?? '', stderr: j.stderr ?? '', exit: j.exit_code ?? j.exitCode ?? null };
}

const mode = process.argv[2] ?? '--diagnose';

if (mode === '--diagnose') {
  const r = await exec(
    'uname -m; node -v; npx -v; docker --version; free -m | head -2; nproc; ls /data/home 2>/dev/null | head -3'
  );
  console.log(r.stdout);
  process.exit(0);
}

if (mode === '--batch') {
  // 1) 上传探针（base64 写文件，避免 heredoc 引号问题）
  const script = fs.readFileSync(path.join(ROOT, 'scripts/radar/probe-standalone.mjs'), 'utf8');
  const b64 = Buffer.from(script, 'utf8').toString('base64');
  console.log(`上传探针 ${script.length} B（base64 ${b64.length} B）…`);

  const up = await exec(`printf '%s' '${b64}' | base64 -d > /tmp/probe.mjs && wc -c /tmp/probe.mjs`);
  if (up.exit !== 0) {
    console.error('上传失败:', up.stderr.slice(0, 300));
    process.exit(1);
  }
  console.log('  ' + up.stdout.trim());

  // 2) 跑 batch（7 个，最长 600s）
  console.log('跑 batch（可能要几分钟）…');
  const run = await exec('cd /tmp && node probe.mjs --batch 2>/tmp/probe.log', 600);
  if (run.stdout) {
    try {
      const parsed = JSON.parse(run.stdout);
      const out = path.join(ROOT, 'data/lab/linux-batch.json');
      fs.writeFileSync(out, JSON.stringify(parsed, null, 2));
      console.log('\n结果：');
      for (const x of parsed.results) {
        console.log(
          `  ${x.ok ? '✅' : '❌'} ${x.name.padEnd(44)} ${x.tools?.count ?? '-'} tools  ${x.tools?.approx_tokens ?? '-'} tok  ${x.ms}ms`
        );
      }
      console.log(`\n→ ${out}`);
    } catch {
      console.log('原始输出（非 JSON）:', run.stdout.slice(0, 1500));
    }
  }
  if (run.stderr) console.log('\nstderr:', run.stderr.slice(0, 600));
  if (run.exit !== 0) console.log('exit:', run.exit);
}
