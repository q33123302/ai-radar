#!/usr/bin/env node
/**
 * 第 5 段：合并进 registry.json + 当日增量 + 更新水位。
 *
 * 合并规则：
 *  - 以 GitHub repo id 为主键（不是 full_name —— 仓库改名后 full_name 会变）。
 *  - tier C 且从未入过库的项目不写入（避免 registry 无限膨胀）。
 *  - 曾经 A/B、这次掉到 C 的项目保留但标 C（页面自动消失，历史仍可查）。
 *  - 今日窗口外的老项目原样保留，last_seen 不动。
 */

import path from 'node:path';
import { readJson, writeJson, DATA } from './lib.mjs';

const GATED = path.join(DATA, 'gated.json');
const REGISTRY = path.join(DATA, 'registry.json');
const STATE = path.join(DATA, 'state.json');
const DAILY_DIR = path.join(DATA, 'daily');

const today = new Date().toISOString().slice(0, 10);

/**
 * slug 一律 {owner}--{repo} 双横杠。
 *
 * 上游 fetch.mjs 生成的 slug 有时是单横杠（n8n-io-n8n、xerj-org-xerj 等 7 个），
 * 那是历史遗留格式。直接透传会产生两类问题：
 *   1. 门禁 3（slug 必须双横杠）拦截
 *   2. 站内链接按双横杠拼 → /p/xerj-org--xerj/ 404
 *
 * 已有双横杠的 slug 必须原样保留 —— 那些 URL 已经被索引，改了就是 404。
 */
function normalizeSlug(fullName, existing) {
  if (existing && existing.includes('--')) return existing;
  const n = String(fullName ?? '');
  return n.includes('/') ? n.replace('/', '--') : (existing ?? n);
}

function toRegistryEntry(x) {
  return {
    id: x.id,
    slug: normalizeSlug(x.full_name, x.slug),
    kind: x.kind,
    repo: {
      full_name: x.full_name,
      html_url: x.html_url,
      homepage: x.homepage || '',
      default_branch: x.default_branch,
      // GitHub 对「有 LICENSE 文件但识别不出类型」的仓库返回 NOASSERTION，
      // 直接显示会在页面上变成一个像协议名的怪词，按未知处理。
      license: x.license === 'NOASSERTION' ? null : x.license,
      language: x.language,
      size_kb: x.size_kb,
    },
    metrics: {
      stars: x.stars,
      forks: x.forks,
      open_issues: x.open_issues,
      created_at: x.created_at,
      pushed_at: x.pushed_at,
      archived: false,
      fork: false,
    },
    gate: { passed: x.gate.passed, score: x.gate.score, tier: x.gate.tier, reasons: x.gate.reasons },
    category: x.category,
    tags: (x.topics ?? []).slice(0, 8),
    clients: x.clients ?? [],
    transport: x.transport ?? [],
    security: x.security ?? { needs_api_key: null, runs_local: null, network_access: null, needs_root: null },
    install: {
      commands: (x.commands ?? []).slice(0, 4),
      configs: (x.configs ?? []).slice(0, 3),
    },
    tool_count: x.tool_count ?? null,
    i18n_status: {},
    first_seen: x.first_seen ?? today,
    last_seen: today,
  };
}

(async () => {
  const gated = readJson(GATED, null);
  if (!gated) {
    console.error('缺少 data/gated.json，先跑 gate.mjs');
    process.exit(1);
  }

  const prev = readJson(REGISTRY, { schema: 1, generated_at: null, counts: {}, projects: [] });
  const byId = new Map((prev.projects ?? []).map((p) => [p.id, p]));

  /**
   * slug 索引：手工导入的项目用的是临时 id（如 902100003），
   * 爬虫抓到同一个仓库时用真实 GitHub id —— 按 id 更新会当成两个项目，
   * 产生重复 slug。这里先用 slug 兜一层，命中就沿用已有条目。
   */
  const bySlug = new Map((prev.projects ?? []).map((p) => [p.slug, p]));

  const added = [];
  let updated = 0;

  for (const x of gated.items) {
    const existing = byId.get(x.id) ?? bySlug.get(x.slug);

    // 从未入过库 + 这次是 C 档 → 不写
    if (!existing && (!x.gate.passed || x.gate.tier === 'C')) continue;

    const entry = toRegistryEntry(x);
    if (existing) {
      entry.first_seen = existing.first_seen ?? today;
      entry.i18n_status = existing.i18n_status ?? {};
      // 保留已有条目的 id，避免手工导入的临时 id 和真实 id 打架
      entry.id = existing.id;
      byId.set(existing.id, entry);
      bySlug.set(entry.slug, entry);
      updated++;
    } else {
      byId.set(x.id, entry);
      bySlug.set(entry.slug, entry);
      added.push(x.slug);
    }
  }

  // 只保留会生成页面的项目 + 曾入库现在降级的（tier C 保留，页面不生成）
  const projects = [...byId.values()].sort((a, b) => b.metrics.stars - a.metrics.stars);

  /**
   * 已实测项目强制 A 档（emit 侧兜底）。
   *
   * gate.mjs 里已经有一段同样的逻辑，但它只遍历 gated.items ——
   * 也就是只覆盖「爬虫抓到了」的项目。手工导入的实测项目（sentry-mcp /
   * mongodb-mcp-server / context7 / mcp-obsidian 这些爬虫没抓到的）
   * 从不流经 gate，于是 registry 里保留着旧 C 档，/p/ 不进 sitemap、
   * 分类页也找不到它们。
   *
   * 实测是比 README 质量分强得多的存在性证据，这里对最终 projects 再扫一遍。
   */
  const labPath = path.join(DATA, 'lab.json');
  const labData = readJson(labPath, { samples: [] });
  const labProbed = new Set(
    (labData.samples ?? [])
      .filter((s) => s?.ok && s?.exact_tokens)
      .map((s) => String(s.repo ?? '').toLowerCase())
      .filter(Boolean)
  );

  /**
   * 仓库改过名的映射，必须和 src/lib/registry.ts 的 REPO_ALIAS 保持一致。
   *
   * 少了这层，getsentry/toolkit 永远匹配不上（lab 里存的是探测时的
   * getsentry/sentry-mcp），emit 的兜底就永远升不到它，gate 一降级
   * 它就从 sitemap 消失 —— 这是它反复掉出索引的真正原因。
   */
  const REPO_ALIAS = {
    'github/github-mcp-server': 'modelcontextprotocol/server-github',
    'getsentry/toolkit': 'getsentry/sentry-mcp',
  };
  const isLabProbed = (fullName) => {
    const k = String(fullName ?? '').toLowerCase();
    return labProbed.has(k) || labProbed.has(REPO_ALIAS[k] ?? '');
  };

  let promoted = 0;
  for (const p of projects) {
    if (!isLabProbed(p.repo?.full_name)) continue;
    if (p.gate.tier !== 'A' || !p.gate.passed) {
      p.gate.tier = 'A';
      p.gate.passed = true;
      if (!p.gate.reasons.includes('probed')) p.gate.reasons.push('probed');
      promoted++;
    }
  }
  if (promoted) console.log(`emit: 已实测项目强制升 A ${promoted} 个（gate 未覆盖的手工导入项）`);

  /**
   * 2026-12-29：只收录真机实测（lab ok:true）的项目。
   * 未实测的一律不写入 registry —— 站点 /all/ /c/ /for/ /p/ 与 sitemap 都只基于 registry，
   * 这样未实测项目不会再以 noindex 薄页形式留在站内。
   */
  const probedProjects = projects.filter((p) => isLabProbed(p.repo?.full_name));

  const counts = {
    total: probedProjects.length,
    tier_a: probedProjects.filter((p) => p.gate.tier === 'A').length,
    tier_b: probedProjects.filter((p) => p.gate.tier === 'B').length,
    pending: probedProjects.filter((p) => p.gate.tier === 'C').length,
  };

  writeJson(REGISTRY, {
    schema: 1,
    generated_at: new Date().toISOString(),
    counts,
    projects: probedProjects,
  });

  // 当日增量：只有真正新入库的项目
  if (added.length) {
    const newOnes = probedProjects.filter((p) => added.includes(p.slug));

    /**
     * 按质量分排序，不再按 owner 字母序 ——
     * 之前 `/daily/2026-12-05/` 第一条是 `21stware/bowel`（mihomo 代理客户端），
     * 纯粹因为 `21` 排在字母表最前，跟「当日值得看」完全没关系。
     */
    const ordered = newOnes.slice().sort((a, b) => b.gate.score - a.gate.score || b.metrics.stars - a.metrics.stars);
    const highlights = ordered.slice(0, 3).map((p) => ({ slug: p.slug, reason: `score ${p.gate.score} · ★${p.metrics.stars}` }));

    writeJson(path.join(DAILY_DIR, `${today}.json`), {
      date: today,
      added: ordered.map((p) => p.slug),
      highlights,
    });
  }

  // 水位：seen_ids 只保留最近 90 天的，避免 JSON 无限增长
  const state = readJson(STATE, { seen_ids: [], runs: [] });
  const seen = new Set(state.seen_ids ?? []);
  for (const x of gated.items) seen.add(x.id);
  const runs = [...(state.runs ?? []), { date: today, candidates: gated.counts.total, added: added.length }].slice(-90);

  writeJson(STATE, {
    last_run: new Date().toISOString(),
    last_date: today,
    seen_ids: [...seen].slice(-30000),
    runs,
  });

  console.log(`registry: ${counts.total} 个（A ${counts.tier_a} / B ${counts.tier_b} / C ${counts.pending}）`);
  console.log(`本次新增 ${added.length} 个 · 更新 ${updated} 个`);
  if (added.length) console.log(`→ data/daily/${today}.json`);
})();
