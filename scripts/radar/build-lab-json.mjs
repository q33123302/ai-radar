/**
 * 从 data/lab/*.json 重建 data/lab.json（LabView 读的汇总文件）。
 *
 * 为什么需要这一步：LabView.astro 读单文件 `data/lab.json`，
 * 而探针产出的是分散的 `data/lab/<slug>.json`。
 * 以前靠手工同步，容易漏 —— 这次 10 个云端实测就没进去。
 *
 *   node scripts/radar/build-lab-json.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIR = path.join(ROOT, 'data', 'lab');
const OUT = path.join(ROOT, 'data', 'lab.json');

const SKIP = new Set(['linux-batch.json', 'cloud-batch.json']);

const samples = [];
for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith('.json') || SKIP.has(f)) continue;
  try {
    const s = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    if (!s?.slug) continue;
    /**
     * 归一化 token 字段。
     *
     * exact_tokens 是 o200k_base 精确计数（新口径），approx_tokens 是旧字段名。
     * 早期数据两个都有，12-09 之后探针只写 exact_tokens —— 下游 LabView
     * 用 approx_tokens 算「单工具 token」，缺了就是 NaN，页面直接印出来。
     * 这里统一补齐，避免每个消费方各写一次 `?? `。
     */
    if (s.exact_tokens != null && s.approx_tokens == null) {
      s.approx_tokens = s.exact_tokens;
    }
    samples.push(s);
  } catch {}
}

// 按 token 降序（失败项无 token，自然沉底）
samples.sort((a, b) => (b.exact_tokens ?? b.approx_tokens ?? 0) - (a.exact_tokens ?? a.approx_tokens ?? 0));

const ok = samples.filter((s) => s.ok);
const fail = samples.filter((s) => !s.ok);

const today = new Date().toISOString().slice(0, 10);
const todayProbed = samples.filter((s) => String(s.probed_at ?? '').slice(0, 10) === today).map((s) => s.slug);

const lab = {
  generated_at: new Date().toISOString(),
  summary: {
    total: samples.length,
    ok: ok.length,
    failed: fail.length,
    /** 精确口径的项目数（o200k_base） */
    exact: samples.filter((s) => s.exact_tokens).length,
  },
  todayProbed,
  changes: [],
  samples,
};

fs.writeFileSync(OUT, JSON.stringify(lab, null, 2));

console.log(`data/lab.json 已重建`);
console.log(`  总计 ${samples.length} · 成功 ${ok.length} · 失败 ${fail.length} · 精确口径 ${lab.summary.exact}`);
console.log(`\n=== 榜单顺序（前 10）===`);
samples.slice(0, 10).forEach((s) => {
  const tok = s.exact_tokens ?? s.approx_tokens;
  console.log(
    `  ${String(tok ?? '—').padStart(6)} tok  ${String(s.real_tool_count ?? '—').padStart(3)} tools  ${s.repo}${s.exact_tokens ? '' : '  (旧口径)'}`
  );
});
