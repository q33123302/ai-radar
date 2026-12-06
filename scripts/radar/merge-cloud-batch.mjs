/**
 * 把 cloud-batch.json 拆成单个 data/lab/<slug>.json，
 * 与本地探针产出的格式统一，供 /lab/ 和 /p/ 页面读取。
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'data/lab/cloud-batch.json');

const arr = JSON.parse(fs.readFileSync(SRC, 'utf8'));
let written = 0;
let skipped = 0;

for (const r of arr) {
  if (!r.ok || !r.exact_tokens) {
    skipped++;
    continue;
  }

  // owner/repo → owner--repo（与 registry 的 slug 规则一致）
  const slug = r.name.replace('/', '--').replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase();
  const out = {
    slug,
    repo: r.name,
    first_probed_at: new Date().toISOString(),
    probed_at: new Date().toISOString(),
    probe_count: 1,
    ok: true,
    phase: r.phase,
    elapsed_ms: r.ms,
    real_tool_count: r.real_tool_count,
    real_tool_names: r.real_tool_names ?? [],
    schema_bytes: r.schema_bytes,
    exact_tokens: r.exact_tokens,
    tokenizer: r.tokenizer,
    approx_tokens: r.exact_tokens,
    readme_tool_count: null,
    used_placeholder_env: null,
    command: '(cloud batch)',
    error: null,
    stderr: r.stderr ?? '',
    history: [
      {
        probed_at: new Date().toISOString(),
        ok: true,
        phase: r.phase,
        elapsed_ms: r.ms,
        real_tool_count: r.real_tool_count,
        schema_bytes: r.schema_bytes,
        exact_tokens: r.exact_tokens,
        tokenizer: r.tokenizer,
        approx_tokens: r.exact_tokens,
        error: null,
      },
    ],
  };

  const file = path.join(ROOT, 'data/lab', `${slug}.json`);
  // 已有本地更详细的记录就不覆盖（本地版有 readme_tool_count 等）
  if (fs.existsSync(file)) {
    const prev = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (prev.exact_tokens && prev.real_tool_count) {
      skipped++;
      continue;
    }
  }
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  written++;
}

console.log(`写入 ${written} 个，跳过 ${skipped} 个（失败或已存在）`);

// 汇总当前总数
const all = fs
  .readdirSync(path.join(ROOT, 'data/lab'))
  .filter((f) => f.endsWith('.json') && f !== 'linux-batch.json' && f !== 'cloud-batch.json')
  .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lab', f), 'utf8')))
  .filter((j) => j.ok && j.exact_tokens);

all.sort((a, b) => b.exact_tokens - a.exact_tokens);
console.log(`\n=== 精确实测榜（${all.length} 个）===`);
for (const j of all) {
  const per = Math.round(j.exact_tokens / Math.max(j.real_tool_count, 1));
  console.log(
    `  ${String(j.exact_tokens).padStart(6)} tok  ${String(j.real_tool_count).padStart(3)} tools  ${String(per).padStart(5)}/tool  ${j.repo}`
  );
}
const perTool = all.map((j) => j.exact_tokens / Math.max(j.real_tool_count, 1));
console.log(`\n单工具最贵 ${Math.round(Math.max(...perTool))} / 最便宜 ${Math.round(Math.min(...perTool))} → 跨度 ${(Math.max(...perTool) / Math.min(...perTool)).toFixed(1)}x`);
