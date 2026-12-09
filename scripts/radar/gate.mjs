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
import { isNoise } from './denylist.mjs';

const ENRICHED = path.join(DATA, 'enriched.json');
const GATED = path.join(DATA, 'gated.json');

(async () => {
  const src = readJson(ENRICHED, null);
  if (!src) {
    console.error('缺少 data/enriched.json，先跑 enrich.mjs');
    process.exit(1);
  }

  /**
   * 噪音黑名单：抓取端的 kind 判定太松（tags 里有一个 mcp 就标 mcp-server），
   * 语音识别、地缘政治大屏、金融数据 API 都会混进来。
   * 在打分之前剔除，比事后从 registry 删更彻底 —— 它们连 tier 都不会拿到。
   */
  const beforeNoise = src.items?.length ?? 0;
  if (Array.isArray(src.items)) {
    const removed = [];
    src.items = src.items.filter((x) => {
      if (isNoise(x.full_name)) {
        removed.push(x.full_name);
        return false;
      }
      return true;
    });
    if (removed.length) {
      console.log(`黑名单剔除 ${removed.length} 个噪音：${removed.join(', ')}`);
      console.log(`  ${beforeNoise} → ${src.items.length}`);
    }
  }

  /**
   * 读上一次的分档结果，用于索引防抖。
   *
   * 没有历史（首次跑）时 prevTier 为空 Map，assignTiers 会退化成单阈值行为，
   * 不会误降级任何项目。
   */
  const prevGated = readJson(GATED, null);
  const prevTier = new Map();
  if (prevGated?.items) {
    for (const it of prevGated.items) {
      if (it?.id && it?.gate?.tier) prevTier.set(it.id, it.gate.tier);
    }
  }
  console.log(`历史分档记录: ${prevTier.size} 条（用于索引防抖）`);

  const today = new Date().toISOString().slice(0, 10);

  const scored = src.items.map((x) => {
    const g = evaluate(x);
    return { ...x, gate: { ...g, tier: 'C' } };
  });

  const tiered = assignTiers(scored, { prevTier });

  /**
   * 已实测项目强制 A 档。
   *
   * 探针跑通了 initialize + tools/list —— 这是比 README 长度、topics 命中
   * 强得多的存在性证据。但 assignTiers 只看 README 质量分，
   * 结果 excel-mcp-server（46 工具 / 17.1k tok，真跑通的）被降成 C 档，
   * /c/productivity/ 里就找不到它。
   *
   * 这里读 data/lab.json，lab 里 ok 且精确计数的项目一律拉到 A。
   */
  const labPath = path.join(DATA, 'lab.json');
  const labData = readJson(labPath, { samples: [] });
  const labProbed = new Set(
    (labData.samples ?? [])
      .filter((s) => s?.ok && s?.exact_tokens)
      .map((s) => String(s.repo ?? '').toLowerCase())
      .filter(Boolean)
  );

  /** 仓库改过名的映射，与 src/lib/registry.ts 的 REPO_ALIAS 同步 */
  const REPO_ALIAS = {
    'github/github-mcp-server': 'modelcontextprotocol/server-github',
    'getsentry/toolkit': 'getsentry/sentry-mcp',
  };
  const isLabProbed = (fullName) => {
    const k = String(fullName ?? '').toLowerCase();
    return labProbed.has(k) || labProbed.has(REPO_ALIAS[k] ?? '');
  };

  let promoted = 0;
  for (const x of tiered) {
    if (isLabProbed(x.full_name) && (x.gate.tier !== 'A' || !x.gate.passed)) {
      x.gate.tier = 'A';
      x.gate.passed = true;
      promoted++;
    }
  }
  if (promoted) console.log(`已实测项目强制升 A 档: ${promoted} 个`);

  /**
   * 每日新增上限：只允许每天最多 MAX_NEW_PER_DAY 个新项目进 A/B 档。
   *
   * 为什么必须有这一步：assignTiers 只管「质量分够不够」，不管「一天能进来几个」。
   * 没有上限时一次跑出 100+ 新增 —— 那就是 Google 判「规模化低质内容」的定义：
   * 结构雷同、一天批量生成。质量分过线不等于该一次全上台。
   *
   * 超出的不删，只是这轮标 tier C（不生成页面、不进 sitemap），
   * 下次爬虫还会抓到，分数够了自己会升上来。
   */
  const MAX_NEW_PER_DAY = Number(process.env.MAX_NEW_PER_DAY ?? 8);
  const freshOnes = tiered
    .filter((x) => !prevTier.has(x.id) && x.gate.tier !== 'C' && x.full_name)
    /**
     * 已实测项目不占每日新增额度，也不该被上限降级。
     *
     * 手工导入的实测项目（sentry / mongodb / context7 等）从来不在 prevTier 里
     * —— 它们不流经爬虫，gated.json 里根本没有它们的记录。于是每次都被当成
     * 「今天新过门」的项目，跟真正的新增挤 8 个名额，超了就被 L118 降回 C。
     *
     * 实测跑通是比质量分强得多的证据，一天测几个都该立刻上台。
     */
    .filter((x) => !isLabProbed(x.full_name))
    .sort((a, b) => b.gate.score - a.gate.score);

  if (freshOnes.length > MAX_NEW_PER_DAY) {
    const defer = new Set(freshOnes.slice(MAX_NEW_PER_DAY).map((x) => x.id));
    for (const x of tiered) if (defer.has(x.id)) x.gate.tier = 'C';
    console.log(`新增上限 ${MAX_NEW_PER_DAY}：今天 ${freshOnes.length} 个过门新增，${defer.size} 个推迟到下次`);
    console.log(
      `  留下的：${freshOnes
        .slice(0, MAX_NEW_PER_DAY)
        .map((x) => `${x.full_name ?? x.id}(${x.gate.score})`)
        .join(', ')}`
    );
  }

  const counts = {
    total: tiered.length,
    passed: tiered.filter((x) => x.gate.passed).length,
    tier_a: tiered.filter((x) => x.gate.tier === 'A').length,
    tier_b: tiered.filter((x) => x.gate.tier === 'B').length,
    pending: tiered.filter((x) => x.gate.tier === 'C').length,
  };

  /**
   * 记录防抖实际救回来的项目：上次已索引、这次分数在 [55,70)、本来会被降级。
   * 这个数字能验证滞回是否真的在起作用。
   */
  const saved = tiered.filter((x) => {
    const prev = prevTier.get(x.id);
    return (prev === 'A' || prev === 'B') && x.gate.tier !== 'C' && x.gate.score < 70 && x.gate.score >= 55;
  }).length;

  writeJson(GATED, { generated_at: new Date().toISOString(), date: today, counts, items: tiered });

  console.log(`候选 ${counts.total} · 过门 ${counts.passed} · A ${counts.tier_a} · B ${counts.tier_b} · C ${counts.pending}`);
  console.log(`防抖保住 ${saved} 个边界项目（分数 55–70 且上次已索引）`);

  // 落选原因分布，用于调阈值
  const fail = new Map();
  for (const x of tiered) {
    if (x.gate.passed) continue;
    for (const [k, v] of Object.entries(x.gate.checks)) if (!v) fail.set(k, (fail.get(k) ?? 0) + 1);
  }
  console.log('落选原因：', [...fail.entries()].map(([k, v]) => `${k}=${v}`).join(' '));
})();
