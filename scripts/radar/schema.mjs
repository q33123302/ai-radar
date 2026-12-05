#!/usr/bin/env node
/**
 * 数据契约校验。
 *
 *   node scripts/radar/schema.mjs            # 打印当前数据摘要
 *   node scripts/radar/schema.mjs --validate # 校验，失败退出码 1（CI 用）
 *
 * 校验不通过就让构建中断 —— 宁可当天不发布，也不要发布一批字段缺失的页面。
 */

import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';

const DATA = path.resolve(import.meta.dirname, '../../data');
const REGISTRY = path.join(DATA, 'registry.json');
const I18N_DIR = path.join(DATA, 'i18n');

const Project = z.object({
  id: z.number(),
  slug: z.string().min(3),
  kind: z.enum(['mcp-server', 'agent-skill', 'ai-tool']),
  repo: z.object({
    full_name: z.string().min(3),
    html_url: z.string().url(),
    homepage: z.string().optional(),
    default_branch: z.string(),
    license: z.string().nullable(),
    language: z.string().nullable(),
    size_kb: z.number(),
  }),
  metrics: z.object({
    stars: z.number().nonnegative(),
    forks: z.number().nonnegative(),
    open_issues: z.number().nonnegative(),
    created_at: z.string(),
    pushed_at: z.string(),
    archived: z.boolean(),
    fork: z.boolean(),
  }),
  gate: z.object({
    passed: z.boolean(),
    score: z.number().min(0).max(100),
    tier: z.enum(['A', 'B', 'C']),
    reasons: z.array(z.string()),
  }),
  category: z.string().min(1),
  tags: z.array(z.string()),
  clients: z.array(z.string()),
  transport: z.array(z.string()),
  security: z.object({
    needs_api_key: z.boolean().nullable(),
    runs_local: z.boolean().nullable(),
    network_access: z.boolean().nullable(),
    needs_root: z.boolean().nullable(),
  }),
  install: z.object({
    commands: z.array(z.object({ label: z.string(), cmd: z.string() })),
    configs: z.array(z.object({ client: z.string(), format: z.string(), snippet: z.string() })),
  }),
  tool_count: z.number().int().nonnegative().nullable(),
  first_seen: z.string(),
  last_seen: z.string(),
});

const Registry = z.object({
  schema: z.literal(1),
  generated_at: z.string(),
  counts: z.object({
    total: z.number(),
    tier_a: z.number(),
    tier_b: z.number(),
    pending: z.number(),
  }),
  projects: z.array(Project),
});

const I18n = z.object({
  slug: z.string(),
  lang: z.enum(['zh', 'en', 'ja', 'ko']),
  one_liner: z.string().min(8),
  problem: z.string(),
  features: z.array(z.string()),
  source_quote: z.string(),
});

/* 二期：HuggingFace 模型频道 */
const ModelEntry = z.object({
  id: z.string().min(3),
  slug: z.string().min(3),
  author: z.string(),
  created_at: z.string(),
  last_modified: z.string().nullable(),
  downloads: z.number().nonnegative(),
  likes: z.number().nonnegative(),
  pipeline_tag: z.string().nullable(),
  library_name: z.string().nullable(),
  license: z.string().nullable(),
  gated: z.boolean(),
  tags: z.array(z.string()),
  params: z.number().nullable(),
  params_human: z.string().nullable(),
  quantization: z.string().nullable(),
  vram: z
    .object({
      weights_gb: z.number().nonnegative(),
      kv_cache_gb: z.number().nonnegative(),
      min_vram_gb: z.number().nonnegative(),
      context_tokens: z.number().positive(),
      basis: z.enum(['declared-quant', 'assumed-bf16']),
    })
    .nullable(),
});

const ModelsFile = z.object({
  schema: z.literal(1),
  generated_at: z.string().nullable(),
  channel: z.string(),
  enabled: z.boolean(),
  counts: z.object({ total: z.number() }),
  models: z.array(ModelEntry),
});

const validate = process.argv.includes('--validate');

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(REGISTRY)) {
  if (validate) fail('data/registry.json 不存在');
  console.log('data/registry.json 不存在（首次运行正常），跳过。');
  process.exit(0);
}

const raw = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
const parsed = Registry.safeParse(raw);

if (!parsed.success) {
  if (validate) {
    console.error('✗ registry.json 校验失败：');
    for (const issue of parsed.error.issues.slice(0, 20)) {
      console.error(`  ${issue.path.join('.')} — ${issue.message}`);
    }
    process.exit(1);
  }
  console.warn('! registry.json 结构异常（未加 --validate，仅警告）');
}

// slug 唯一性 + i18n 分片校验
const slugs = new Set();
for (const p of raw.projects ?? []) {
  if (slugs.has(p.slug)) fail(`slug 重复：${p.slug}`);
  slugs.add(p.slug);
}

let i18nCount = 0;
if (fs.existsSync(I18N_DIR)) {
  for (const f of fs.readdirSync(I18N_DIR).filter((x) => x.endsWith('.json'))) {
    const v = JSON.parse(fs.readFileSync(path.join(I18N_DIR, f), 'utf8'));
    const r = I18n.safeParse(v);
    if (!r.success) {
      if (validate) fail(`i18n 分片校验失败：${f} — ${r.error.issues[0]?.message}`);
    }
    i18nCount++;
  }
}

console.log(`✓ registry: ${raw.projects?.length ?? 0} 个项目（A ${raw.counts?.tier_a} / B ${raw.counts?.tier_b} / C ${raw.counts?.pending}）`);
console.log(`✓ i18n 分片: ${i18nCount} 个`);
console.log(`✓ slug 唯一: ${slugs.size}`);

// 二期：模型频道（一期 enabled=false、models=[] 是合法状态）
const MODELS = path.join(DATA, 'models.json');
if (fs.existsSync(MODELS)) {
  let mf;
  try {
    mf = JSON.parse(fs.readFileSync(MODELS, 'utf8'));
  } catch (e) {
    if (validate) fail(`data/models.json 不是合法 JSON：${e.message}`);
    mf = null;
  }
  if (mf) {
    const r = ModelsFile.safeParse(mf);
    if (!r.success) {
      if (validate) {
        console.error('✗ models.json 校验失败：');
        for (const issue of r.error.issues.slice(0, 10)) console.error(`  ${issue.path.join('.')} — ${issue.message}`);
        process.exit(1);
      }
      console.warn('! models.json 结构异常（未加 --validate，仅警告）');
    }
    console.log(`✓ models: ${mf.counts?.total ?? 0} 个（enabled=${mf.enabled}）`);
  }
} else {
  console.log('· models.json 不存在（二期频道未启用，正常）');
}
