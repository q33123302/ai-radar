#!/usr/bin/env node
/**
 * IndexNow 推送 —— 把 URL 秒推给 Bing / Yandex / Seznam / Naver。
 *
 * 为什么优先于社交媒体：
 *   - 零门槛：不需要账号，站点根目录放一个 key 文件即可
 *   - 立即生效：Bing 侧通常 24–48 小时开始出展现（Google 冷启动要几周）
 *   - ChatGPT Search / Copilot 底层都吃 Bing 索引
 *
 * 前提：key 文件已部署到 https://ai.dengwolai.com/<key>.txt
 *
 *   node scripts/radar/indexnow.mjs                    推全部可索引 URL
 *   node scripts/radar/indexnow.mjs --only=new         只推 lab/token/convert/builder/vs
 *   node scripts/radar/indexnow.mjs --url=/en/lab/     推指定 URL（可重复）
 *   node scripts/radar/indexnow.mjs --dry              只看会推什么，不真发
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SITE = 'https://ai.dengwolai.com';
const PUBLIC = path.join(ROOT, 'public');

const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);

/**
 * key 文件就在 public/ 下，文件名即 key。
 *
 * 注意：可能同时存在多个历史 key（IndexNow 允许多 key），
 * 所以**按 mtime 取最新的那个**，不要随机 find 一个 —— 之前踩过这个坑，
 * 推了旧 key 导致 403。
 */
function findKey() {
  const files = fs
    .readdirSync(PUBLIC)
    .filter((f) => /^[0-9a-f]{32}\.txt$/i.test(f))
    .map((f) => ({ f, mtime: fs.statSync(path.join(PUBLIC, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (!files.length) return null;
  return files[0].f.replace(/\.txt$/, '');
}

const KEY = findKey();
if (!KEY) {
  console.error('public/ 下找不到 32 位 hex 的 key 文件');
  process.exit(1);
}

/* ── 收集 URL ── */
let urls = [];

if (argv.url) {
  const list = Array.isArray(argv.url) ? argv.url : [argv.url];
  urls = list.map((u) => (u.startsWith('http') ? u : SITE + (u.startsWith('/') ? u : '/' + u)));
} else {
  // 从 sitemap 汇总里拿全部 URL
  const sitemapIndex = path.join(ROOT, 'dist', 'sitemap-index.xml');
  const dir = path.join(ROOT, 'dist');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^sitemap-(zh|en|ja|ko)\.xml$/.test(f)) : [];

  if (files.length) {
    for (const f of files) {
      const s = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const m of s.matchAll(/<loc>([^<]+)<\/loc>/g)) urls.push(m[1].trim());
    }
  }

  if (argv.only === 'new') {
    urls = urls.filter((u) => /\/(lab|token|convert|builder|vs)\//.test(u) || /\/(lab|token|convert|builder)\/$/.test(u));
  }
}

urls = [...new Set(urls)];

if (!urls.length) {
  console.error('没有可推的 URL（先 npm run build 生成 dist/sitemap-*.xml）');
  process.exit(1);
}

console.log(`key      ${KEY}`);
console.log(`key 位置 ${SITE}/${KEY}.txt`);
console.log(`URL 数   ${urls.length}\n`);

if (argv.dry) {
  urls.slice(0, 30).forEach((u) => console.log('  ' + u));
  if (urls.length > 30) console.log(`  …还有 ${urls.length - 30} 条`);
  console.log('\n[dry run] 未发送');
  process.exit(0);
}

/* ── 推送（单次最多 10000 条，分批）── */
const BATCH = 10000;
let totalOk = 0;
let totalFail = 0;

for (let i = 0; i < urls.length; i += BATCH) {
  const chunk = urls.slice(i, i + BATCH);
  const body = {
    host: 'ai.dengwolai.com',
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: chunk,
  };

  try {
    const r = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    });
    // 200/202 = 接受；其余看状态码
    if (r.status === 200 || r.status === 202) {
      console.log(`✓ 第 ${Math.floor(i / BATCH) + 1} 批 ${chunk.length} 条 → ${r.status}`);
      totalOk += chunk.length;
    } else {
      const text = await r.text().catch(() => '');
      console.log(`✗ 第 ${Math.floor(i / BATCH) + 1} 批 → ${r.status} ${text.slice(0, 120)}`);
      totalFail += chunk.length;
    }
  } catch (e) {
    console.log(`✗ 第 ${Math.floor(i / BATCH) + 1} 批失败: ${e.message}`);
    totalFail += chunk.length;
  }
}

console.log(`\n完成：接受 ${totalOk} 条${totalFail ? ` · 失败 ${totalFail} 条` : ''}`);
console.log('Bing 侧通常 24–48 小时开始出展现。');
