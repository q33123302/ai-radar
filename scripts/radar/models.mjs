#!/usr/bin/env node
/**
 * 二期抓取入口：HuggingFace 每日新开源模型。
 *
 * 一期不跑这一步。启用时：
 *   node scripts/radar/models.mjs
 *   → data/models.json（enabled 自动置 true，页面立刻变成真实列表）
 *
 * 反过来的回退：把 data/models.json 的 enabled 改回 false，页面退回占位页。
 */

import path from 'node:path';
import { recentModels, toModelEntry } from './hf.mjs';
import { writeJson, DATA } from './lib.mjs';
import { huggingfaceDays } from './sources.mjs';

const FILE = path.join(DATA, 'models.json');
// 天数来自 data/sources.json 的 huggingface 源；没有配置时回落到环境变量 / 7 天
const DAYS = huggingfaceDays() || Number(process.env.HF_DAYS ?? 7);
const LIMIT = Number(process.env.HF_LIMIT ?? 200);

/** 二期准入门：拿不到参数量或量化信息的模型不进库（与项目页同一思路） */
function gateModel(m) {
  if (!m.params) return { passed: false, reason: 'no-params' };
  if (m.gated) return { passed: true, reason: 'gated-but-listed' };
  return { passed: true, reason: 'ok' };
}

(async () => {
  console.log(`拉取最近 ${DAYS} 天的模型，上限 ${LIMIT}`);
  const raw = await recentModels({ days: DAYS, limit: LIMIT });
  console.log(`HF 返回 ${raw.length} 个`);

  const models = [];
  const skipped = new Map();

  for (const r of raw) {
    const entry = toModelEntry(r);
    const g = gateModel(entry);
    if (!g.passed) {
      skipped.set(g.reason, (skipped.get(g.reason) ?? 0) + 1);
      continue;
    }
    models.push(entry);
  }

  writeJson(FILE, {
    schema: 1,
    generated_at: new Date().toISOString(),
    channel: 'huggingface',
    enabled: models.length > 0,
    counts: { total: models.length },
    models,
  });

  console.log(`入库 ${models.length} 个`);
  if (skipped.size) console.log('跳过原因：', [...skipped.entries()].map(([k, v]) => `${k}=${v}`).join(' '));
  console.log(`→ ${path.relative(process.cwd(), FILE)}`);
  console.log('\n下一步：把 data/models.json 的 enabled 保持 true，重新 npm run build 即可看到频道上线。');
})();
