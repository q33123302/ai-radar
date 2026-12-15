#!/usr/bin/env node
/**
 * 第 2 段：抓 README 并做结构化解析。
 *
 * 只对「值得花配额」的候选抓 README：星数过低且非新项目的直接跳过，
 * 把 core 配额留给有希望的仓库。ETag 缓存让重复仓库返回 304（不计配额）。
 *
 * 输出 data/enriched.json。
 */

import path from 'node:path';
import { gh, readJson, writeJson, flushEtags, stripBadges, extractConfig, extractToolCount, detectClients, detectSecurity, detectTransport, detectCategory, daysSince, DATA } from './lib.mjs';
import { fetchDocsBundle } from './enrich-docs.mjs';

/**
 * README 之外的文档增量（docs/ · CHANGELOG · package.json · pyproject.toml · homepage）。
 * 默认关闭：全量 1200 个项目每个多 5-8 次 API 调用会撞 5000/h 限额\n * 并拖爆 45 分钟 job 上限。只给 backfill-missing.mjs（10 个补录仓库）用。
 */
const FETCH_DOCS = process.env.RADAR_ENRICH_DOCS === '1';

const CANDIDATES = path.join(DATA, 'candidates.json');
const ENRICHED = path.join(DATA, 'enriched.json');

const MAX_FETCH = Number(process.env.MAX_README_FETCH ?? 500);

/** 预筛：星数太低又不是新项目的，不值得花一次 core 配额 */
function worthFetching(c) {
  if (c.is_new) return true;
  if (c.stars >= 20) return true;
  return daysSince(c.pushed_at) <= 14;
}

async function readme(c) {
  // contents API 会返回 base64；比 raw.githubusercontent 稳（不受分支名变化影响）
  const { data, notModified } = await gh(`/repos/${c.full_name}/readme`, { useCache: true });
  if (notModified) return { text: null, notModified: true };
  if (!data?.content) return { text: '', notModified: false };
  const text = Buffer.from(data.content, data.encoding ?? 'base64').toString('utf8');
  return { text, notModified: false, sha: data.sha };
}

(async () => {
  const cand = readJson(CANDIDATES, null);
  if (!cand) {
    console.error('缺少 data/candidates.json，先跑 fetch.mjs');
    process.exit(1);
  }
  const prev = readJson(ENRICHED, { items: [] });
  const prevById = new Map((prev.items ?? []).map((x) => [x.id, x]));

  const queue = cand.items.filter(worthFetching).slice(0, MAX_FETCH);
  console.log(`候选 ${cand.items.length} 个，本次抓 README ${queue.length} 个（上限 ${MAX_FETCH}）`);

  const out = [];
  let fetched = 0;
  let reused = 0;
  let skipped = 0;

  for (const c of cand.items) {
    const old = prevById.get(c.id);

    // 不在抓取队列里：沿用旧数据，或标记为未抓取
    if (!queue.some((q) => q.id === c.id)) {
      if (old?.readme_len) {
        out.push({ ...c, ...old, meta: c });
        reused++;
      } else {
        out.push({ ...c, readme_len: 0, readme_sha: null, configs: [], commands: [], tool_count: null, clients: [], security: null, transport: [], category: detectCategory(c.topics, c.description), skipped: true });
        skipped++;
      }
      continue;
    }

    const r = await readme(c);

    if (r.notModified && old?.readme_len) {
      out.push({ ...c, ...old, meta: c });
      reused++;
      continue;
    }

    const md = r.text ?? '';
    const clean = stripBadges(md);
    const parsed = extractConfig(md);

    // 文档增量：docs/ · CHANGELOG · package.json · pyproject.toml · homepage
    // 失败时返回全空结构，不影响主流程
    let docs = null;
    if (FETCH_DOCS) {
      try {
        docs = await fetchDocsBundle(c);
      } catch {
        docs = null;
      }
    }

    out.push({
      ...c,
      readme_len: clean.length,
      readme_sha: r.sha ?? null,
      readme_head: clean.slice(0, 4000), // 给 i18n 段用的原文，不进 registry
      configs: parsed.configs,
      commands: parsed.commands,
      tool_count: extractToolCount(md),
      clients: detectClients(md, parsed),
      security: detectSecurity(md, parsed),
      transport: detectTransport(md, parsed),
      category: detectCategory(c.topics, c.description),
      docs,
      skipped: false,
    });
    fetched++;
    if (docs && (docs.docs_sources?.length ?? 0) > 0) {
      console.log(`  + 文档增量 ${c.full_name}: ${docs.docs_sources.join(', ')}`);
    }
    if (fetched % 50 === 0) console.log(`  已抓 ${fetched}...`);
  }

  writeJson(ENRICHED, { generated_at: new Date().toISOString(), items: out });
  flushEtags();

  console.log(`抓取 ${fetched} · 复用 ${reused} · 跳过 ${skipped}`);
  console.log(`→ ${path.relative(process.cwd(), ENRICHED)}`);
})();
