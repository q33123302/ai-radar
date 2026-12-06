#!/usr/bin/env node
/**
 * 清库：把「非 AI / 非 MCP」的仓库降到 tier C（noindex + 不进 sitemap）。
 *
 * 背景：门 3 原本接受 `topics 命中 mcp/agent/skill/llm 之一`，而这类标签太泛 ——
 * 实测抓进来的 345 个项目里混着音乐播放器（nuclear）、旅行规划器（TREK）、
 * 无头电商（spree）、Windows 文件启动器（WinShun）、复古游戏机模拟器（Geartowns）。
 * 它们靠一个泛 topic 混进来，却和真 MCP 项目一样占用索引额度。
 *
 * 判定（保留条件，任一成立）：
 *   1. 仓库名里含 AI/MCP 词（作为独立词）
 *   2. topics **前 3 位**含 mcp/mcp-server/model-context-protocol/agent/llm 等核心词
 *   3. 能解析出真实的 mcpServers 配置块（最硬的证据，不管标签写什么）
 *
 * 注意：只降低 tier，不删除数据 —— 它们仍是真实开源项目，只是不该占索引。
 *
 *   node scripts/radar/purge-non-ai.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const DRY = process.argv.includes('--dry');

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));

const NAME_AI = /(^|[-_/.\s])(mcp|agent|agents|skill|skills|llm|ai|rag|claude|cursor|openai|anthropic|embedding|vector|prompt|gpt|genai|asr|tts|ocr)([-_/.\s]|$)/i;

/**
 * 核心标签用**词边界匹配**而不是固定集合 —— 固定集合会误伤：
 *   `agent-framework` / `agent-memory` / `ai-alignment` / `asr` / `a2a-mcp`
 * 这些都不是精确的 'agent' / 'ai'，但显然是 AI 项目。
 * 实测漏掉它们会导致 FunASR（语音识别 21k 星）、rocketride（agent 框架 19.9k 星）
 * 被误降级。
 */
const CORE_RE = /(^|[-_])(mcp|mcps|agent|agents|agentic|llm|ai|rag|asr|tts|ocr|skill|skills|claude|openai|anthropic|gpt|genai|prompt|embedding|a2a)([-_]|$)/;

/**
 * 明确的「非 AI 主业」标签。
 *
 * 有些项目会顺带在自己 topics 里写 `ai-agents` / `ai`（比如电商框架集成 AI 客服），
 * 但主业与 MCP / AI 工具无关。只看「有没有 AI 标签」会把它们全放进来：
 * `spree/spree` 是 Ruby 电商框架，topics 第一位就是 `ai-agents`。
 *
 * 用**精确业务词**判定，避免误伤 `ai-music`（AI 音效生成）这类真 AI 项目。
 */
const BIZ_TAG = new Set([
  'e-commerce',
  'ecommerce',
  'shopping',
  'shop',
  'store',
  'commerce',
  'music-player',
  'travel',
  'itinerary',
  'booking',
  'hotel',
  'recipe',
  'food',
  'emulator',
  'rom',
  'proxy',
  'vpn',
  'clash',
  'wallpaper',
  'logo',
  'brand-assets',
  'crm',
  'erp',
  'comic',
  'comics',
  'fhir',
  'ecommerce-api',
  'ecommerce-platform',
  'ecommerce-framework',
  'b2b-commerce',
]);

function keep(p) {
  const tags = (p.tags ?? []).map((t) => String(t).toLowerCase());
  const name = p.repo.full_name.toLowerCase();

  /**
   * 0) 名字里就是 mcp / model-context-protocol → 铁证，先放行。
   *    否则会被业务词误伤：`w1ccc/sap-data-mcp` 是 SAP 的 MCP server，
   *    但 topics 里有 `erp`，按业务词先判就会被降级。
   */
  if (/\bmcp\b|model-context-protocol/.test(name)) return { keep: true, why: 'name-mcp' };

  // 1) 主业是非 AI 业务 → 降级（哪怕 topics 里塞了 ai 标签，如 spree 电商框架）
  if (tags.some((t) => BIZ_TAG.has(t))) return { keep: false, why: 'biz-domain' };

  // 2) 仓库名含其它 AI 词
  if (NAME_AI.test(p.repo.full_name)) return { keep: true, why: 'name' };

  // 3) topics 前 3
  if (tags.slice(0, 3).some((t) => CORE_RE.test(t))) return { keep: true, why: 'topic-top3' };

  // 4) 真实配置块（最硬）
  if ((p.install?.configs ?? []).length > 0) return { keep: true, why: 'config' };

  return { keep: false, why: 'none' };
}

const purge = [];
for (const p of reg.projects) {
  const r = keep(p);
  if (!r.keep) purge.push({ p, ...r });
}

console.log(`总 ${reg.projects.length} · 需降级 ${purge.length} 个\n`);
purge.slice(0, 30).forEach(({ p }) => {
  console.log(`  ${String(p.repo.full_name).padEnd(42)} ★${String(p.metrics.stars).padStart(7)}  ${p.category.padEnd(12)} topics=${(p.tags ?? []).slice(0, 3).join('/')}`);
});
if (purge.length > 30) console.log(`  ...还有 ${purge.length - 30} 个`);

if (DRY) process.exit(0);

let changed = 0;
for (const { p } of purge) {
  if (p.gate.tier !== 'C') {
    p.gate.tier = 'C';
    p.gate.passed = false;
    p.gate.reasons = [...(p.gate.reasons ?? []), 'not-ai'];
    changed++;
  }
}

reg.counts = {
  total: reg.projects.length,
  tier_a: reg.projects.filter((p) => p.gate.tier === 'A').length,
  tier_b: reg.projects.filter((p) => p.gate.tier === 'B').length,
  pending: 0,
};

fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

console.log(`\n✓ 降级 ${changed} 个到 tier C`);
console.log(`  现在：A ${reg.counts.tier_a} · B ${reg.counts.tier_b} · C ${reg.projects.filter((p) => p.gate.tier === 'C').length}`);
