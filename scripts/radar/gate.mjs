#!/usr/bin/env node
/**
 * 第 3 段：四道准入门 + 打分 + 分档。
 *
 * 判定逻辑在 gates.mjs（纯函数，可单测）；本文件只负责读写。
 * 任何一道不过 → tier C，不生成页面。
 *
 * 输出 data/gated.json
 */

import path from 'node:path';
import { readJson, writeJson, DATA } from './lib.mjs';
import { evaluate, assignTiers } from './gates.mjs';

const ENRICHED = path.join(DATA, 'enriched.json');
const GATED = path.join(DATA, 'gated.json');

(async () => {
  const src = readJson(ENRICHED, null);
  if (!src) {
    console.error('缺少 data/enriched.json，先跑 enrich.mjs');
    process.exit(1);
  }

  const today = new Date().toISOString().slice(0, 10);

  const scored = src.items.map((x) => {
    const g = evaluate(x);
    return { ...x, gate: { ...g, tier: 'C' } };
  });

  const tiered = assignTiers(scored);

  const counts = {
    total: tiered.length,
    passed: tiered.filter((x) => x.gate.passed).length,
    tier_a: tiered.filter((x) => x.gate.tier === 'A').length,
    tier_b: tiered.filter((x) => x.gate.tier === 'B').length,
    pending: tiered.filter((x) => x.gate.tier === 'C').length,
  };

  writeJson(GATED, { generated_at: new Date().toISOString(), date: today, counts, items: tiered });

  console.log(`候选 ${counts.total} · 过门 ${counts.passed} · A ${counts.tier_a} · B ${counts.tier_b} · C ${counts.pending}`);

  // 落选原因分布，用于调阈值
  const fail = new Map();
  for (const x of tiered) {
    if (x.gate.passed) continue;
    for (const [k, v] of Object.entries(x.gate.checks)) if (!v) fail.set(k, (fail.get(k) ?? 0) + 1);
  }
  console.log('落选原因：', [...fail.entries()].map(([k, v]) => `${k}=${v}`).join(' '));
})();
