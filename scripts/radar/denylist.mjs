/**
 * 噪音黑名单：抓取端 kind 判定太松（tags 里有一个 mcp 就标 mcp-server），
 * 结果语音识别、地缘政治大屏、金融数据 API 都混进来了。
 *
 * 这份名单在 gate 之后强制剔除，且永久生效 —— 否则每次爬虫都会重新捞回来
 * （koala73/worldmonitor 和 modelscope/FunASR 就是这样回来两次的）。
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

/**
 * 永久拉黑。判定依据写在注释里，方便日后复核。
 */
export const NOISE_DENYLIST = {
  // 地缘政治情报大屏 —— 与 MCP / Agent Skill / AI 编码代理无关，删过两次又爬回来
  'koala73/worldmonitor': '地缘政治情报大屏，非 AI 工具',
  // 语音识别模型（阿里达摩院）—— tags 硬塞了 mcp-server，实际是 ASR 推理框架
  'modelscope/FunASR': '语音识别推理框架，非 MCP Server',
  // GitOps / K8s 运维工具 —— 有 ai-agents 标签但主体是 ArgoCD/FluxCD 操作
  'skyhook-io/radar': 'GitOps 运维工具，非 AI/MCP',
  // 金融数据 API 封装 —— mcp 只是附带的适配层
  'akfamily/aktools': '金融数据 API，MCP 仅为附属适配',
  // 用户历史点名过的（nuclear/TREK/spree/WinShun/bowel 已在更早一轮删除）
  'nuclear': '音乐播放器，非 AI 工具',
  'TREK': '自托管旅行规划，非 AI 工具',
};

export function isNoise(repoFullName) {
  const key = String(repoFullName || '').toLowerCase();
  return Object.entries(NOISE_DENYLIST).some(([pattern, reason]) => {
    const p = pattern.toLowerCase();
    return key === p || key.endsWith(`/${p}`) || key.startsWith(`${p}/`);
  });
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  const REG = `${ROOT}/data/registry.json`;
  const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
  const before = reg.projects.length;

  const removed = [];
  reg.projects = reg.projects.filter((p) => {
    if (isNoise(p.repo.full_name)) {
      removed.push(p.repo.full_name);
      return false;
    }
    return true;
  });

  if (removed.length === 0) {
    console.log('○ 没有命中黑名单');
    process.exit(0);
  }

  const tierCount = (t) => reg.projects.filter((p) => p.gate?.tier === t).length;
  reg.counts = { total: reg.projects.length, tier_a: tierCount('A'), tier_b: tierCount('B'), pending: 0 };
  fs.writeFileSync(REG, JSON.stringify(reg, null, 2));

  console.log(`✓ 移除 ${removed.length} 个噪音：`);
  removed.forEach((r) => console.log(`    ${r}  — ${NOISE_DENYLIST[Object.keys(NOISE_DENYLIST).find((k) => r.toLowerCase().includes(k.toLowerCase()))] ?? ''}`));
  console.log(`  registry: ${before} → ${reg.projects.length}`);
  console.log(`  tier: A ${reg.counts.tier_a} / B ${reg.counts.tier_b}`);
}
