#!/usr/bin/env node
/**
 * 第 1 段：从 GitHub Search 拉候选仓库。
 *
 * 六个查询覆盖三类目标（MCP Server / Agent Skill / 开源 AI 工具），
 * 每个查询取 2 页 × 100 条。PAT 下 search 限额 30/min，六次查询绰绰有余。
 *
 * 输出 data/candidates.json —— 只有 search 接口返回的元数据，
 * README 与配置解析在 enrich 段做（那一步消耗 core 配额，要单独控量）。
 */

import path from 'node:path';
import { gh, slugify, writeJson, readJson, flushEtags, hasToken, DATA } from './lib.mjs';
import { githubQueries } from './sources.mjs';

const CANDIDATES = path.join(DATA, 'candidates.json');
const STATE = path.join(DATA, 'state.json');

const FULL = process.argv.includes('--no-cache');
const today = new Date().toISOString().slice(0, 10);
const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10); // 30 天窗口

// 查询来自 data/sources.json（后台可改）；文件缺失时回落到内置默认
const QUERIES = githubQueries(since);

async function searchPage(q, page) {
  const url = `/search/repositories?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=100&page=${page}`;
  const { data } = await gh(url, { useCache: !FULL });
  return data?.items ?? [];
}

(async () => {
  // --dry：只打印将要执行的查询，不消耗配额。改完 sources.json 先用这个核对。
  if (process.argv.includes('--dry')) {
    console.log(`窗口起点 since=${since}（30 天）`);
    console.log(`共 ${QUERIES.length} 个查询：`);
    for (const q of QUERIES) console.log(`  [${q.kind.padEnd(12)}] ${q.id ?? '-'}  ${q.q}`);
    return;
  }

  if (!hasToken()) {
    console.warn('! 未检测到 GITHUB_TOKEN：匿名限额 60/h + search 10/min，很可能中途被限速。');
    console.warn('  本地调试请先 export GITHUB_TOKEN=...；CI 里由 secrets.RADAR_GH_TOKEN 提供。');
  }

  const state = readJson(STATE, { last_run: null, seen_ids: [] });
  const seen = new Set(state.seen_ids ?? []);
  const byId = new Map();

  for (const { q, kind } of QUERIES) {
    process.stdout.write(`查询 ${kind}: ${q}\n`);
    for (let page = 1; page <= 2; page++) {
      const items = await searchPage(q, page);
      if (!items.length) break;
      for (const it of items) {
        if (it.fork || it.archived) continue;
        if (byId.has(it.id)) continue;
        byId.set(it.id, {
          id: it.id,
          full_name: it.full_name,
          slug: slugify(it.full_name),
          kind,
          html_url: it.html_url,
          homepage: it.homepage ?? '',
          default_branch: it.default_branch,
          license: it.license?.spdx_id ?? null,
          language: it.language ?? null,
          size_kb: it.size ?? 0,
          stars: it.stargazers_count ?? 0,
          forks: it.forks_count ?? 0,
          open_issues: it.open_issues_count ?? 0,
          created_at: it.created_at,
          pushed_at: it.pushed_at,
          topics: it.topics ?? [],
          description: it.description ?? '',
          is_new: !seen.has(it.id),
        });
      }
      if (items.length < 100) break;
    }
  }

  const all = [...byId.values()].sort((a, b) => b.stars - a.stars);
  writeJson(CANDIDATES, { generated_at: new Date().toISOString(), since, total: all.length, items: all });
  flushEtags();

  console.log(`\n候选 ${all.length} 个（去重后），其中新出现 ${all.filter((c) => c.is_new).length} 个`);
  console.log(`→ ${path.relative(process.cwd(), CANDIDATES)}`);
})();
