/**
 * 任务 1.1：下架明显与 MCP / Agent Skill / AI 编码代理无关的普通软件。
 *
 * 不是 demote 到 tier C（那样只是不进 sitemap，数据还在首页候选池里），
 * 而是**从 registry 和 i18n 里彻底移除** —— 站的点位是「高纯度 MCP 工作台」，
 * 留着电商框架和音乐播放器只会稀释这个信号。
 *
 *   node scripts/radar/purge-noise.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REG = path.join(ROOT, 'data', 'registry.json');
const I18N = path.join(ROOT, 'data', 'i18n');
const DRY = process.argv.includes('--dry');

/**
 * 明确无关的仓库。逐个给理由 —— 以后有人问「为什么删这个」能对得上。
 */
const NOISE = [
  { repo: 'nukeop/nuclear', why: '音乐流媒体播放器，与 MCP 无关' },
  { repo: 'liketrek/TREK', why: '旅游行程规划器，与 MCP 无关' },
  { repo: 'spree/spree', why: 'Ruby 电商框架，与 MCP 无关' },
  { repo: 'LingCore/WinShun', why: 'Windows 启动器，与 MCP 无关' },
  { repo: '21stware/bowel', why: '网络代理客户端，与 MCP 无关' },
  { repo: 'modelscope/FunASR', why: '语音识别模型库，非 MCP Server / Skill（tier=A 混进来的）' },
];

const reg = JSON.parse(fs.readFileSync(REG, 'utf8'));
const before = reg.projects.length;
const removed = [];

for (const n of NOISE) {
  const idx = reg.projects.findIndex((p) => p.repo.full_name.toLowerCase() === n.repo.toLowerCase());
  if (idx < 0) {
    console.log(`  ○ ${n.repo} — 已不在 registry`);
    continue;
  }
  const p = reg.projects[idx];
  removed.push({ slug: p.slug, repo: p.repo.full_name, tier: p.gate.tier, why: n.why });
  if (!DRY) {
    reg.projects.splice(idx, 1);
    // 连带清掉它的四语 i18n 分片，避免变成孤儿文件
    let files = 0;
    for (const lang of ['zh', 'en', 'ja', 'ko']) {
      const f = path.join(I18N, `${p.slug}.${lang}.json`);
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
        files++;
      }
    }
    removed[removed.length - 1].i18nFiles = files;
  }
}

console.log(`\n=== 移除 ${removed.length} 个噪音仓库 ===`);
removed.forEach((r) => console.log(`  ${r.repo.padEnd(26)} tier=${r.tier}  ${r.why}`));

if (DRY) {
  console.log('\n[dry run] 未写入');
  process.exit(0);
}

fs.writeFileSync(REG, JSON.stringify(reg, null, 2));
console.log(`\nregistry: ${before} → ${reg.projects.length}（-${before - reg.projects.length}）`);
console.log('完成。下一步：npm run lab:rebuild && npm run build');
