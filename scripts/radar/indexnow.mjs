#!/usr/bin/env node
/**
 * IndexNow 推送：把新页面直接推给 Bing / Yandex / Seznam。
 *
 * 为什么这件事优先于所有社交渠道：
 *   - **零门槛**：不需要任何账号，只要站点根目录有一个 key 文件
 *   - **立刻生效**：Bing 侧通常 24–48 小时开始出展现，Google 冷启动要几周
 *   - **ChatGPT Search / Copilot 底层都吃 Bing 索引**
 *
 * 前提：key 文件已部署到 https://ai.dengwolai.com/<key>.txt
 *
 *   node scripts/radar/indexnow.mjs                 # 推全部可索引 URL
 *   node scripts/radar/indexnow.mjs --only=new      # 只推最近新增的
 *   node scripts/radar/indexnow.mjs --url=/en/lab/  # 推指定 URL
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SITE = 'https://ai.dengwolai.com';
const PUBLIC = path.join(ROOT, 'public');

/**
 * key 文件就在 public/ 下，文件名即 key。
 *
 * 注意：可能同时存在多个历史 key（IndexNow 允许多 key），所以不能随便 find 一个，
 * 要按修改时间取最新的 —— 否则提交的 keyLocation 和内容对不上会返回 4xx。
 */
const keyFiles = fs
  .readdirSync(PUBLIC)
  .filter((f) => /^[0-9a-f]{32}\.txt$/.test(f))
  .map((f) => ({ f, mtime: fs.statSync(path.join(PUBLIC, f)).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime);

if (keyFiles.length === 0) {
  console.error('public/ 下没有 32 位 hex key 文件，先生成');
  process.exit(1);
}
const KEY = keyFiles[0].f.replace(/\.txt$/, '');
if (keyFiles.length > 1) {
  console.log(`注意：public/ 下有 ${keyFiles.length} 个 key 文件，使用最新的 ${KEY}`);
  console.log(`      其余：${keyFiles.slice(1).map((k) => k.f).join(', ')}`);
}

const argv = process.argv.slice(2);
const ONLY = argv.find((a) => a.startsWith('--url='))?.slice(6);
const NEW = argv.includes('--only=new');

/** 从构建产物的 sitemap 里取全部索引页（比读 lib/urls 更接近实况） */
function collectUrls() {
  if (ONLY) return [`${SITE}${ONLY.startsWith('/') ? ONLY : '/' + ONLY}`];

  const urls = [];
  for (const l of ['zh', 'en', 'ja', 'ko']) {
    const p = path.join(ROOT, 'dist', `sitemap-${l}.xml`);
    if (!fs.existsSync(p)) continue;
    const s = fs.readFileSync(p, 'utf8');
    for (const m of s.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const u = m[1].trim();
      if (!urls.includes(u)) urls.push(u);
    }
  }
  return urls;
}

let urls = collectUrls();

if (NEW) {
  // 只推工具页与对比页（内容最独特、最需要尽快被索引的）
  const PRIORITY = ['/lab/', '/token/', '/convert/', '/builder/', '/vs/'];
  urls = urls.filter((u) => PRIORITY.some((p) => u.includes(p)));
}

if (urls.length === 0) {
  console.error('没有可推送的 URL');
  process.exit(1);
}

// IndexNow 单次上限 10000，分批
const BATCH = 500;
let okBatches = 0;
let failBatches = 0;

for (let i = 0; i < urls.length; i += BATCH) {
  const chunk = urls.slice(i, i + BATCH);
  const body = {
    host: new URL(SITE).host,
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: chunk,
  };
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  // IndexNow 成功返回 200 或 202，204 表示无需处理
  const ok = [200, 202, 204].includes(r.status);
  console.log(`  批次 ${i / BATCH + 1}: ${chunk.length} 个 URL → ${r.status} ${ok ? '✓' : '✗'}`);
  if (!ok) {
    const t = await r.text().catch(() => '');
    console.log('    ' + t.slice(0, 300));
    failBatches++;
  } else okBatches++;
}

console.log(`\n推送完成：${okBatches} 批成功 / ${failBatches} 批失败，共 ${urls.length} 个 URL`);
console.log(`key: ${KEY}`);
console.log(`keyLocation: ${SITE}/${KEY}.txt`);
