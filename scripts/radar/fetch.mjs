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

const CANDIDATES = path.join(DATA, 'candidates.json');
const STATE = path.join(DATA, 'state.json');

const FULL = process.argv.includes('--no-cache');
const today = new Date().toISOString().slice(0, 10);
const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10); // 30 天窗口

const QUERIES = [
  // 新发布的 MCP Server
  { q: `topic:mcp-server created:>${since}`, kind: 'mcp-server' },
  // 活跃且有一定星数的 MCP Server（防止新项目全漏）
  { q: `topic:mcp-server pushed:>${since} stars:>=20`, kind: 'mcp-server' },
  // 泛 mcp topic（很多项目只打 mcp 不打 mcp-server）
  { q: `topic:mcp created:>${since}`, kind: 'mcp-server' },
  // Agent Skill
  { q: `topic:agent-skill created:>${since}`, kind: 'agent-skill' },
  { q: `topic:claude-skill created:>${since}`, kind: 'agent-skill' },
  // 开源 AI 工具（名字或描述里带 mcp）
  { q: `mcp in:name,description created:>${since} stars:>=10`, kind: 'ai-tool' },
];

async function searchPage(q, page) {
  const url = `/search/repositories?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=100&page=${page}`;
  const { data } = await gh(url, { useCache: !FULL });
  return data?.items ?? [];
}

(async () => {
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
