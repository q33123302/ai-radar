#!/usr/bin/env node
/**
 * IndexNow 主动推送 —— 一次 POST 同步 Bing / Yandex / Naver / Seznam。
 *
 * Naver 在 IndexNow 参与方名单里，这是韩文区唯一能主动推送的通道
 * （Google 不吃 IndexNow，Naver 主索引仍需 Search Advisor 提交 sitemap）。
 *
 * 用法：
 *   node scripts/indexnow.mjs --from=data/daily/2026-12-05.json   # 只推当日新增（推荐）
 *   node scripts/indexnow.mjs --changed                            # 推本次构建产物（10 分钟内）
 *   node scripts/indexnow.mjs --all                                # 推 dist 下全部页面
 *   node scripts/indexnow.mjs --urls /en/p/foo--bar/               # 指定路径
 *   node scripts/indexnow.mjs --dry                                # 只打印
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const KEY_FILE = path.join(ROOT, '.indexnow-key');
const HOST = 'ai.dengwolai.com';
const ORIGIN = `https://${HOST}`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_BATCH = 10000;

const LANGS = [
  { code: 'zh', prefix: '' },
  { code: 'en', prefix: '/en' },
  { code: 'ja', prefix: '/ja' },
  { code: 'ko', prefix: '/ko' },
];

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const ONLY_CHANGED = args.includes('--changed');
const ALL = args.includes('--all');
const fromIdx = args.indexOf('--from');
const FROM = fromIdx >= 0 ? args[fromIdx + 1] : null;
const urlsIdx = args.indexOf('--urls');
const customUrls = urlsIdx >= 0 ? args.slice(urlsIdx + 1) : null;

function readKey() {
  if (!fs.existsSync(KEY_FILE)) throw new Error(`缺少密钥文件 ${KEY_FILE}`);
  return fs.readFileSync(KEY_FILE, 'utf8').trim();
}

/** 从当日增量生成四语 URL */
function urlsFromDaily(file) {
  const d = JSON.parse(fs.readFileSync(path.resolve(ROOT, file), 'utf8'));
  const urls = [];
  // 当日汇总页四语
  for (const l of LANGS) urls.push(`${ORIGIN}${l.prefix}/daily/${d.date}/`);
  // 新增项目四语详情页
  for (const slug of d.added ?? []) {
    for (const l of LANGS) urls.push(`${ORIGIN}${l.prefix}/p/${slug}/`);
  }
  return urls;
}

function collectFromDist() {
  if (!fs.existsSync(DIST)) throw new Error('dist 不存在，先 npm run build');
  const urls = [];
  const walk = (dir, rel = '') => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const relPath = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        if (ent.name === '_astro') continue;
        walk(full, relPath);
      } else if (ent.name === 'index.html') {
        if (ONLY_CHANGED) {
          const age = Date.now() - fs.statSync(full).mtimeMs;
          if (age > 10 * 60 * 1000) continue;
        }
        urls.push(`${ORIGIN}${rel ? `/${rel}/` : '/'}`);
      }
    }
  };
  walk(DIST);
  return [...new Set(urls)];
}

async function verifyKey(key) {
  const url = `${ORIGIN}/${key}.txt`;
  try {
    const res = await fetch(url);
    if (!res.ok) return { ok: false, url, reason: `HTTP ${res.status}` };
    const body = (await res.text()).trim();
    if (body !== key) return { ok: false, url, reason: 'key 文件内容不匹配' };
    return { ok: true, url };
  } catch (e) {
    return { ok: false, url, reason: String(e.message || e) };
  }
}

async function submit(batch, key) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: `${ORIGIN}/${key}.txt`, urlList: batch }),
  });
  return { status: res.status, ok: res.status === 200 || res.status === 202 };
}

(async () => {
  const key = readKey();

  let urls;
  if (customUrls?.length) {
    urls = customUrls.map((u) => (u.startsWith('http') ? u : `${ORIGIN}${u.startsWith('/') ? u : '/' + u}`));
  } else if (FROM) {
    urls = urlsFromDaily(FROM);
  } else {
    urls = collectFromDist();
  }

  if (!urls.length) {
    console.log('没有要推送的 URL');
    return;
  }

  console.log(`待推送 ${urls.length} 个 URL${FROM ? `（来自 ${FROM}）` : ONLY_CHANGED ? '（仅本次构建）' : ''}`);

  const check = await verifyKey(key);
  if (!check.ok) {
    console.error(`密钥验证失败：${check.url} → ${check.reason}`);
    console.error('keyLocation 必须先能公开访问，否则 IndexNow 会拒绝整批请求。');
    process.exit(1);
  }
  console.log(`密钥验证通过：${check.url}`);

  if (DRY) {
    console.log('\n--dry 模式，不发送。前 10 个：');
    urls.slice(0, 10).forEach((u) => console.log('  ' + u));
    if (urls.length > 10) console.log(`  ...还有 ${urls.length - 10} 个`);
    return;
  }

  let ok = 0;
  for (let i = 0; i < urls.length; i += MAX_BATCH) {
    const batch = urls.slice(i, i + MAX_BATCH);
    const r = await submit(batch, key);
    if (r.ok) {
      ok += batch.length;
      console.log(`  批次 ${Math.floor(i / MAX_BATCH) + 1}：${batch.length} 个 → HTTP ${r.status}`);
    } else {
      console.error(`  批次 ${Math.floor(i / MAX_BATCH) + 1} 失败 → HTTP ${r.status}`);
    }
  }
  console.log(`\n完成：${ok}/${urls.length} 已提交（Bing / Yandex / Naver / Seznam）`);
})();
