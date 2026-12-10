/**
 * HuggingFace 频道读取层 —— 二期接入点。
 *
 * 一期 `data/models.json` 的 enabled=false、models=[]，
 * 页面据此渲染成「二期开放」的 noindex 占位页，不产生薄页。
 * 二期跑 `npm run radar:models` 填上数据、把 enabled 改成 true，页面自动变成真实列表。
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Lang } from '../i18n/site';

const DATA = path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA, 'models.json');

export interface ModelEntry {
  id: string;
  slug: string;
  author: string;
  created_at: string;
  last_modified: string | null;
  downloads: number;
  likes: number;
  pipeline_tag: string | null;
  library_name: string | null;
  license: string | null;
  gated: boolean;
  tags: string[];
  params: number | null;
  params_human: string | null;
  quantization: string | null;
  vram: {
    weights_gb: number;
    kv_cache_gb: number;
    min_vram_gb: number;
    context_tokens: number;
    basis: 'declared-quant' | 'assumed-bf16';
  } | null;
}

export interface ModelsFile {
  schema: number;
  generated_at: string | null;
  channel: string;
  enabled: boolean;
  counts: { total: number };
  models: ModelEntry[];
}

let cached: ModelsFile | null = null;

export function modelsFile(): ModelsFile {
  if (cached) return cached;
  try {
    cached = JSON.parse(fs.readFileSync(FILE, 'utf8')) as ModelsFile;
  } catch {
    cached = {
      schema: 1,
      generated_at: null,
      channel: 'huggingface',
      enabled: false,
      counts: { total: 0 },
      models: [],
    };
  }
  return cached;
}

/** 频道是否已上线（一期恒为 false） */
export function modelsEnabled(): boolean {
  const f = modelsFile();
  return f.enabled && f.models.length > 0;
}

export function models(): ModelEntry[] {
  return modelsEnabled() ? modelsFile().models : [];
}

export function modelBySlug(slug: string): ModelEntry | undefined {
  return models().find((m) => m.slug === slug);
}

/** 模型页的索引规则：与项目页同构，但二期才有数据 */
export function modelIndexable(m: ModelEntry, lang: Lang): boolean {
  // 一期无数据；二期沿用同一套分层：只有带参数量与量化信息的才值得索引
  if (!m.params || !m.vram) return false;
  return true;
}

/**
 * 模型频道整体是否够格被索引。
 *
 * 与列表页 `MIN_LIST_PROJECTS = 3` 同一条纪律：只有 1-2 个模型时，
 * /models/ 正文不到 200 字符，是典型薄页。此阶段列表页与详情页统一 noindex，
 * 等数据攒够 3 条再放开 —— 否则会出现「HTML 说 index、sitemap 却不收」的自相矛盾。
 */
export function modelsIndexable(): boolean {
  return modelsEnabled() && modelsFile().models.length >= 3;
}
