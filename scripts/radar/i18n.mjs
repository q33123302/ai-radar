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

/**
 * 数据源默认是 gated.json。
 * 补历史缺口时（monorepo 子项目是 import-probed-monorepo.mjs 直接写进 registry 的，
 * 不经过 gate 也就不在 gated.json 里），用 GATED_FILE 指向临时清单即可复用整套 prompt 与校验。
 */
const GATED = process.env.GATED_FILE ? path.resolve(process.env.GATED_FILE) : path.join(DATA, 'gated.json');
const I18N_DIR = path.join(DATA, 'i18n');

/**
 * 提供商优先级：data/providers.json（后台配的）> 环境变量 > 内置默认。
 *
 * 早期版本只读环境变量，导致后台里填的 base_url / key 完全没生效 ——
 * 后台显示「已配置」，实际仍在跑降级模式，这个不一致比没有后台更坑。
 */
function loadProvider() {
  try {
    const f = JSON.parse(fs.readFileSync(path.join(DATA, 'providers.json'), 'utf8'));
    const p = (f.llm ?? []).find((x) => x.enabled !== false && x.api_key && x.base_url);
    if (p) return p;
  } catch {
    // 没有配置文件就走环境变量
  }
  return null;
}

const provider = loadProvider();

const BASE_URL = provider?.base_url || process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
const API_KEY = provider?.api_key || process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || '';
const MODEL = provider?.model || process.env.LLM_MODEL || 'deepseek-chat';
const BUDGET = Number(process.env.DAILY_BUDGET ?? 200);
/**
 * 推理模型（如 deepseek-v4.1-flash）会先消耗一大段 reasoning token 再输出正文。
 * 实测：max_tokens=900 时 reasoning 占 726、正文被截断成非法 JSON；
 * max_tokens=3000 时 reasoning 1524 + 正文 977，四语完整。
 * 所以不能沿用早期按「正文长度」估的 900。
 */
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS ?? 5000);
/** 串行 171 个要 20 分钟，并发 3 压到 6 分钟左右 */
const CONCURRENCY = Number(process.env.I18N_CONCURRENCY ?? 3);

// 只打印域名，不打完整 URL —— 万一 providers.json 被误提交，日志也不会带出端点路径
  if (provider) {
    let host = '(invalid)';
    try {
      host = new URL(BASE_URL).host;
    } catch {}
    console.log(`提供商：${provider.id} · ${host} · ${MODEL}`);
  }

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

async function callLLM(x, maxTokens = MAX_TOKENS) {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: maxTokens,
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
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    // 推理模型每次的 reasoning 长度会波动，同样 max_tokens 有时够有时不够。
    // 截断是最高频的失败原因，重试一次并给双倍预算，比直接丢弃项目划算。
    if (maxTokens < MAX_TOKENS * 2) {
      return callLLM(x, maxTokens * 2);
    }
    throw e;
  }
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

  /**
   * 定向补齐：I18N_ONLY=slug1,slug2 只处理指定项目。
   * 日常全量跑不受影响；补历史缺口时用它，避免为了 17 个页面重跑全部 133 个。
   */
  const only = (process.env.I18N_ONLY ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const scope = only.length ? need.filter((x) => only.includes(x.slug)) : need;

  console.log(`目标 ${targets.length} 个，需要生成 ${need.length} 个，本次处理 ${scope.length} 个，预算 ${BUDGET}`);

  if (!API_KEY) {
    console.warn('! 未配置 LLM_API_KEY：只生成中文机械摘要，日/韩/英不生成（页面自动 noindex）。');
  }

  const queue = scope.slice(0, BUDGET);
  const total = queue.length; // queue 会被 shift 光，进度必须用快照长度
  let ok = 0;
  let hallucinated = 0;
  let failed = 0;
  let done = 0;

  async function processOne(x) {
    try {
      const out = API_KEY ? await callLLM(x) : fallbackZh(x);

      const grounded = API_KEY ? quoteIsGrounded(out.source_quote, x.readme_head || '') : true;
      if (!grounded) {
        hallucinated++;
        console.warn(`  ✗ ${x.full_name}：source_quote 在 README 中找不到，判为幻觉，跳过`);
        return;
      }

      let wrote = 0;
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
        wrote++;
      }
      if (wrote > 0) ok++;
    } catch (e) {
      failed++;
      console.warn(`  ✗ ${x.full_name}：${String(e.message || e).slice(0, 120)}`);
    } finally {
      done++;
      if (done % 10 === 0) console.log(`  进度 ${done}/${total}（成功 ${ok} · 失败 ${failed}）`);
    }
  }

  // 并发池：每个 worker 从共享队列里取下一个，避免一次性打满 API 限流
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    while (queue.length) {
      const x = queue.shift();
      if (!x) break;
      await processOne(x);
    }
  });
  await Promise.all(workers);

  console.log(`\n完成 ${ok} · 幻觉拦截 ${hallucinated} · 失败 ${failed}`);
  const skipped = scope.length - total;
  if (skipped > 0) console.log(`超预算跳过 ${skipped} 个，明日继续`);
})();
