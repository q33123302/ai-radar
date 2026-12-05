#!/usr/bin/env node
/**
 * 第 4 段：四语摘要。
 *
 * 两个设计要点：
 *  1. 一次调用输出四语 —— 否则 200 个项目 × 4 语 = 800 次调用，成本与耗时都翻四倍。
 *  2. source_quote 必须在 README 原文里字面出现，否则整条判为幻觉、不落盘。
 *     这是防「编造功能」最有效的一道机械校验，比 prompt 里写十遍「不要编造」都管用。
 *
 * 输出 data/i18n/<slug>.<lang>.json
 * 无 LLM key 时降级：只用 GitHub description 生成中文摘要，其余三语不生成（页面自动 noindex）。
 */

import path from 'node:path';
import fs from 'node:fs';
import { readJson, writeJson, DATA } from './lib.mjs';
import { quoteIsGrounded } from './gates.mjs';

const GATED = path.join(DATA, 'gated.json');
const I18N_DIR = path.join(DATA, 'i18n');

const BASE_URL = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
const API_KEY = process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || '';
const MODEL = process.env.LLM_MODEL || 'deepseek-chat';
const BUDGET = Number(process.env.DAILY_BUDGET ?? 200);

const LANGS = ['zh', 'en', 'ja', 'ko'];

const SYSTEM = `你是开源项目编辑，为开发者写项目简介。
只依据用户给的 README 摘录，不得引入摘录中没有出现的功能、集成、公司名、协议或数字。
如果摘录信息不足以说明用途，one_liner 就照实写「README 未说明具体用途」，不要猜。
输出严格 JSON，不要 markdown 代码围栏。`;

function userPrompt(x) {
  return `项目：${x.full_name}
GitHub 描述：${x.description || '(无)'}
topics：${(x.topics || []).join(', ') || '(无)'}
README 摘录：
"""
${(x.readme_head || '').slice(0, 3000)}
"""

生成四种语言，输出 JSON：
{
  "zh": {"one_liner": "≤40字，说清解决什么问题", "problem": "1-2句，说明没有它会怎样", "features": ["3条，每条≤15字"]},
  "en": {"one_liner": "...", "problem": "...", "features": ["...","...","..."]},
  "ja": {"one_liner": "...", "problem": "...", "features": ["...","...","..."]},
  "ko": {"one_liner": "...", "problem": "...", "features": ["...","...","..."]},
  "source_quote": "从上面 README 摘录里原样复制一句最能说明用途的英文原文，必须逐字一致"
}`;
}

/** 机械校验：source_quote 必须字面出现在 README 里（实现在 gates.mjs，selftest 同源验证） */

async function callLLM(x) {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 900,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: userPrompt(x) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const raw = json.choices?.[0]?.message?.content ?? '';
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(cleaned);
}

/** 无 key 时的降级：只用 GitHub 描述，不编造 */
function fallbackZh(x) {
  const desc = (x.description || '').trim();
  return {
    zh: {
      one_liner: desc ? desc.slice(0, 60) : 'README 未说明具体用途',
      problem: desc || '暂无描述',
      features: [],
    },
    source_quote: '',
  };
}

function validLang(v) {
  if (!v || typeof v.one_liner !== 'string') return false;
  const n = v.one_liner.trim().length;
  return n >= 8 && n <= 120;
}

(async () => {
  const src = readJson(GATED, null);
  if (!src) {
    console.error('缺少 data/gated.json，先跑 gate.mjs');
    process.exit(1);
  }

  fs.mkdirSync(I18N_DIR, { recursive: true });

  // 只处理会生成页面的项目
  const targets = src.items.filter((x) => x.gate.passed && x.gate.tier !== 'C');

  // 已有四语且 README 未变的跳过
  const need = targets.filter((x) => {
    const have = LANGS.every((l) => fs.existsSync(path.join(I18N_DIR, `${x.slug}.${l}.json`)));
    if (!have) return true;
    try {
      const prev = JSON.parse(fs.readFileSync(path.join(I18N_DIR, `${x.slug}.zh.json`), 'utf8'));
      return prev.readme_sha !== x.readme_sha;
    } catch {
      return true;
    }
  });

  console.log(`目标 ${targets.length} 个，需要生成 ${need.length} 个，预算 ${BUDGET}`);

  if (!API_KEY) {
    console.warn('! 未配置 LLM_API_KEY：只生成中文机械摘要，日/韩/英不生成（页面自动 noindex）。');
  }

  const queue = need.slice(0, BUDGET);
  let ok = 0;
  let hallucinated = 0;
  let failed = 0;

  for (const x of queue) {
    try {
      const out = API_KEY ? await callLLM(x) : fallbackZh(x);

      const grounded = API_KEY ? quoteIsGrounded(out.source_quote, x.readme_head || '') : true;
      if (!grounded) {
        hallucinated++;
        console.warn(`  ✗ ${x.full_name}：source_quote 在 README 中找不到，判为幻觉，跳过`);
        continue;
      }

      for (const lang of LANGS) {
        const v = out[lang];
        if (!validLang(v)) continue; // 该语失败就不写文件，页面据此 noindex
        writeJson(path.join(I18N_DIR, `${x.slug}.${lang}.json`), {
          slug: x.slug,
          lang,
          generated_at: new Date().toISOString(),
          model: API_KEY ? MODEL : 'fallback-description',
          readme_sha: x.readme_sha,
          one_liner: v.one_liner.trim(),
          problem: (v.problem ?? '').trim(),
          features: Array.isArray(v.features) ? v.features.slice(0, 3) : [],
          source_quote: out.source_quote ?? '',
          quality: { grounded, review: 'auto_pass' },
        });
      }
      ok++;
      if (ok % 20 === 0) console.log(`  已生成 ${ok}...`);
    } catch (e) {
      failed++;
      console.warn(`  ✗ ${x.full_name}：${String(e.message || e).slice(0, 120)}`);
    }
  }

  console.log(`\n完成 ${ok} · 幻觉拦截 ${hallucinated} · 失败 ${failed}`);
  if (need.length > queue.length) console.log(`超预算跳过 ${need.length - queue.length} 个，明日继续`);
})();
