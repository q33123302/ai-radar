import path from 'node:path';
/**
 * 已测项目清单：每天跑新实测前先查这个，避免重复。
 *
 * 什么时候**需要**重测（这几种不算浪费）：
 *   1. 探针升级 —— 比如 v1 只存工具名、v2 加了 description 和参数，
 *      这时重测 22 个是必要的（2026-12-07 做过一次）
 *   2. 项目发新版 —— tool 数或 schema 明显变了
 *   3. 之前失败的现在可能修好了 —— 比如换个包名
 *
 * 什么时候**不该**重测：
 *   纯为了「今天也得跑几个」而重跑已成功的 —— 数据没变，纯浪费。
 */

import fs from 'node:fs';

const lab = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../data/lab.json'), 'utf8'));

const ok = lab.samples.filter((s) => s.ok && s.exact_tokens).sort((a, b) => b.exact_tokens - a.exact_tokens);
const fail = lab.samples.filter((s) => !s.ok);

/** 单复数：1 tool / N tools */
const tw = (n) => `${n} ${n === 1 ? 'tool' : 'tools'}`;

console.log(`════════ 已测成功 ${ok.length} 个（不要重复测）════════\n`);
ok.forEach((s, i) => {
  const day = String(s.probed_at).slice(0, 10);
  const per = Math.round(s.exact_tokens / Math.max(s.real_tool_count, 1));
  console.log(
    `${String(i + 1).padStart(2)}. ${String(s.exact_tokens).padStart(6)} tok  ${tw(s.real_tool_count).padStart(9)}  ${String(per).padStart(4)}/tool  ${day}  ${s.repo}`
  );
});

console.log(`\n════════ 已测失败 ${fail.length} 个 ════════\n`);
fail.forEach((s) => {
  console.log(`  ${s.repo}`);
  console.log(`     原因: ${s.error ?? s.phase ?? '(未记录)'}`);
  if (s.command) console.log(`     命令: ${s.command}`);
  if (s.notes) console.log(`     备注: ${s.notes.slice(0, 160)}`);
  console.log();
});

console.log('\n════════ 明天可测的候选（都没测过）════════\n');
const CANDIDATES = [
  ['redis/mcp-redis', 'npx -y @redis/mcp-redis', '需 Docker Redis'],
  ['qdrant/mcp-server-qdrant', 'uvx mcp-server-qdrant', '需 Docker Qdrant'],
  ['designcomputer/mysql_mcp_server', 'uvx mysql-mcp-server', '需 Docker MySQL'],
  ['bytebase/dbhub', 'npx -y @bytebase/dbhub --dsn DSN', '需真实 DSN，已失败一次'],
  ['isaacwasserman/mcp-snowflake-server', 'uvx mcp_snowflake_server', '需 Snowflake 账号'],
];

const done = new Set(ok.map((s) => s.repo.toLowerCase()).concat(fail.map((s) => s.repo.toLowerCase())));
CANDIDATES.forEach(([repo, cmd, note]) => {
  const isDone = done.has(repo.toLowerCase());
  console.log(`  ${isDone ? '○ 已测' : '✓ 可测'}  ${repo.padEnd(42)} ${note}`);
  if (!isDone) console.log(`         ${cmd}`);
});
