#!/usr/bin/env node
/**
 * 生成「/skills/{slug} → /p/{owner}--{repo}/」精准 301 的映射表。
 *
 * 为什么用 Pages Function 而不是 _redirects：四语 × 有无尾斜杠 × 750 个仓库名
 * 远超 Cloudflare Pages 静态重定向上限（2000）。_redirects 只保留 /skills 与
 * /{lang}/skills 精确路径，所有 /skills/<slug> 交给 functions/_middleware.js
 * 运行时查这张表：命中 → 301 到对应 /p/ 项目页；未命中 → 301 到 /{lang}/all/。
 *
 * 键的构成（全部小写）：
 *   1. repo name（full_name 的 owner 后那段）在 registry 里唯一 → 项目 slug
 *   2. 重名的 repo name（mcp-server ×4 等）不收录，避免猜错 → 走 /all/ 兜底
 *   3. 去掉 -skill / -skills 后缀的别名（唯一且不与既有键冲突时收录）
 *   4. 项目 slug 本身（owner--repo），兼容外链写成 /skills/owner--repo 的情况
 *
 * 数据源：data/registry.json（收录项目全集，含 tier C——旧外链不能 404）。
 * 输出：functions/_skills-map.json（运行时）+ docs/skills-301-map.md（人工可读）
 */
import fs from 'node:fs';

const reg = JSON.parse(fs.readFileSync('data/registry.json', 'utf8'));
const projects = reg.projects;

const nameCount = new Map();
for (const p of projects) {
  const n = p.repo.full_name.split('/')[1].toLowerCase();
  nameCount.set(n, (nameCount.get(n) || 0) + 1);
}

/** @type {Map<string, string>} key → project slug */
const map = new Map();
const ambiguous = [];
for (const p of projects) {
  const n = p.repo.full_name.split('/')[1].toLowerCase();
  if (nameCount.get(n) === 1) map.set(n, p.slug);
  else if (!ambiguous.includes(n)) ambiguous.push(n);
}

// 别名：去 -skill / -skills 后缀
let aliasAdded = 0;
for (const p of projects) {
  const n = p.repo.full_name.split('/')[1].toLowerCase();
  if (nameCount.get(n) !== 1) continue;
  const base = n.replace(/[-_]?skills?$/, '');
  if (!base || base === n) continue;
  if (map.has(base) && map.get(base) !== p.slug) continue; // 冲突就不收
  if (!map.has(base)) { map.set(base, p.slug); aliasAdded++; }
}

// 项目 slug 本身（owner--repo）
let slugKeys = 0;
for (const p of projects) {
  const k = p.slug.toLowerCase();
  if (!map.has(k)) { map.set(k, p.slug); slugKeys++; }
}

const sorted = Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync('functions/_skills-map.json', JSON.stringify(sorted, null, 0) + '\n');

// 人工可读的映射表
const rows = Object.entries(sorted)
  .map(([k, v]) => `| \`/skills/${k}\` | \`/p/${v}/\` |`)
  .join('\n');
const md = `# /skills/{slug} → /p/{owner}--{repo}/ 映射表（自动生成）

生成脚本：\`scripts/radar/build-skills-map.mjs\`　数据源：\`data/registry.json\`（${projects.length} 个项目）

运行时：\`functions/_middleware.js\` 对 \`/skills/<key>\` 与 \`/{en,ja,ko}/skills/<key>\`（可带尾斜杠）查 \`functions/_skills-map.json\`：
- 命中 → **301** 到 \`/{lang}/p/<slug>/\`（\`{lang}\` 省略 = 中文）
- 未命中（含重名 \`${ambiguous.join('、') || '无'}\`）→ **301** 到 \`/{lang}/all/\`

共 **${Object.keys(sorted).length}** 个键：仓库名（唯一）${nameCount.size - ambiguous.length} · 去后缀别名 ${aliasAdded} · 项目 slug 直写 ${slugKeys}。

| 旧 slug（/skills/ 后面那段） | 301 目标 |
|---|---|
${rows}
`;
fs.writeFileSync('docs/skills-301-map.md', md);

console.log('skills map keys:', Object.keys(sorted).length, '| alias:', aliasAdded, '| slug keys:', slugKeys, '| ambiguous skipped:', ambiguous);
