#!/usr/bin/env node
/**
 * 补译脚本 —— 给已有中文摘要、但缺 en/ja/ko 的项目做翻译。
 *
 * 为什么单独一个：`i18n.mjs` 的输入是 `gated.json`（抓取流水线产物），
 * 而 seed 项目和早期手工入库的项目不在其中，永远轮不到翻译。
 * 结果是 modelcontextprotocol/servers、context7 这些旗舰页在英/日/韩站
 * 只有仓库名当摘要，还被 noindex。
 *
 * 做法：读已有 zh 摘要 → LLM 翻成三语 → 写文件。翻译不需要 source_quote 校验
 * （原文引用沿用中文那份），只需要结构合法。
 *
 *   node scripts/radar/translate-existing.mjs [--dry]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'data');
const I18N = path.join(DATA, 'i18n');
const DRY = process.argv.includes('--dry');
const LANGS = ['en', 'ja', 'ko'];

const providerFile = path.join(DATA, 'providers.json');
const provider = (() => {
  try {
    const f = JSON.parse(fs.readFileSync(providerFile, 'utf8'));
    return (f.llm ?? []).find((x) => x.enabled !== false && x.api_key && x.base_url);
  } catch {
    return null;
  }
})();

const BASE_URL = provider?.base_url || process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
const API_KEY = provider?.api_key || process.env.LLM_API_KEY || '';
const MODEL = provider?.model || process.env.LLM_MODEL || 'deepseek-chat';
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS ?? 5000);

if (!API_KEY) {
  console.error('没有可用的 LLM key');
  process.exit(1);
}

const registry = JSON.parse(fs.readFileSync(path.join(DATA, 'registry.json'), 'utf8'));

function readLang(slug, lang) {
  try {
    return JSON.parse(fs.readFileSync(path.join(I18N, `${slug}.${lang}.json`), 'utf8'));
  } catch {
    return null;
  }
}

function writeLang(slug, lang, payload) {
  const file = path.join(I18N, `${slug}.${lang}.json`);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
  fs.renameSync(tmp, file);
}

const SYSTEM = `你是技术翻译，把中文的开源项目摘要翻译成目标语言。
保持原意，不要新增功能、集成或数字。不要加解释，只输出 JSON。`;

async function translate(zh, targetLang, repoName) {
  const langName = { en: 'English', ja: '日本語', ko: '한국어' }[targetLang];
  const res = await fetch(`${BASE_URL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: `项目：${repoName}
把下面中文摘要翻译成 ${langName}，输出 JSON：
{"one_liner":"...","problem":"...","features":["...","...","..."]}

中文原文：
one_liner: ${zh.one_liner}
problem: ${zh.problem}
features: ${JSON.stringify(zh.features ?? [])}`,
        },
      ],
    }),
  });

  if (!res.ok) throw new Error(`LLM ${res.status}`);
  const json = await res.json();
  const raw = json.choices?.[0]?.message?.content ?? '';
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(cleaned);
}

(async () => {
  const todo = [];

  for (const p of registry.projects) {
    const zh = readLang(p.slug, 'zh');
    if (!zh) continue;
    for (const lang of LANGS) {
      if (readLang(p.slug, lang)) continue;
      todo.push({ p, zh, lang });
    }
  }

  console.log(`需要补译 ${todo.length} 条（${new Set(todo.map((t) => t.p.slug)).size} 个项目）`);
  if (DRY) {
    todo.forEach((t) => console.log(`  ${t.p.repo.full_name} → ${t.lang}`));
    return;
  }

  let ok = 0;
  let failed = 0;

  for (const { p, zh, lang } of todo) {
    try {
      const out = await translate(zh, lang, p.repo.full_name);
      if (!out?.one_liner) throw new Error('空结果');

      writeLang(p.slug, lang, {
        slug: p.slug,
        lang,
        generated_at: new Date().toISOString(),
        model: `${MODEL} (translated from zh)`,
        readme_sha: zh.readme_sha ?? null,
        one_liner: String(out.one_liner).trim(),
        problem: String(out.problem ?? '').trim(),
        features: Array.isArray(out.features) ? out.features.slice(0, 3) : [],
        source_quote: zh.source_quote ?? '',
        quality: { grounded: false, review: 'translated' },
      });

      ok++;
      console.log(`  ✓ ${p.repo.full_name} → ${lang}`);
    } catch (e) {
      failed++;
      console.warn(`  ✗ ${p.repo.full_name} → ${lang}: ${String(e.message).slice(0, 100)}`);
    }
  }

  console.log(`\n完成 ${ok} · 失败 ${failed}`);
})();
