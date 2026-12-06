#!/usr/bin/env node
/**
 * 清洗存量 README 安装命令。
 *
 * 解析器（lib.mjs extractConfig）已经改成先合并 `\` 续行再切行，但那只对**新抓取**生效。
 * registry.json 里的历史数据还是旧解析器的产物，留着半截命令：
 *   `npx skills add pascalorg/editor \`
 *   `docker run -d -p 3000:3000 -v pascal-data:/data \`
 * 复制出去根本跑不了，比没有更糟。
 *
 * 这里按同一套规则回洗：丢掉以 \ 结尾、带省略号、只剩动词的残句。
 *
 *   node scripts/radar/clean-commands.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const DRY = process.argv.includes('--dry');

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));

/** 一条命令是否可执行 */
function usable(cmd) {
  const c = String(cmd ?? '').trim();
  if (!c) return false;
  if (/\\$/.test(c)) return false;                       // 断行残留
  if (/(…|\.\.\.)\s*$/.test(c)) return false;            // 省略号示意
  if (c.split(/\s+/).length < 2) return false;           // 只剩动词
  if (/^(npx|uvx|pip3?|docker|claude mcp add|npm i|pnpm dlx|bunx)$/.test(c)) return false;
  return true;
}

let projectsTouched = 0;
let removed = 0;
const samples = [];

for (const p of reg.projects) {
  const before = p.install?.commands ?? [];
  const after = before.filter((x) => usable(x.cmd));
  if (after.length === before.length) continue;

  removed += before.length - after.length;
  projectsTouched++;
  if (samples.length < 6) {
    const bad = before.filter((x) => !usable(x.cmd))[0];
    if (bad) samples.push(`${p.slug}: ${String(bad.cmd).slice(0, 60)}`);
  }
  p.install.commands = after;
}

if (!DRY) fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

console.log(`受影响项目 ${projectsTouched} 个，移除不可执行命令 ${removed} 条${DRY ? '（dry）' : ''}`);
samples.forEach((s) => console.log(`  ${s}`));

// 校验
const still = reg.projects.reduce(
  (n, p) => n + (p.install?.commands ?? []).filter((x) => !usable(x.cmd)).length,
  0
);
const total = reg.projects.reduce((n, p) => n + (p.install?.commands ?? []).length, 0);
console.log(`清洗后仍不可执行: ${still} · 剩余命令总数: ${total}`);
