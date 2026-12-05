/**
 * HuggingFace 数据层 —— 二期「每日新开源模型参数/量化/硬件需求速查」的接入点。
 *
 * 一期不调用这个模块（`npm run radar` 只跑 GitHub 链路），
 * 但接口、字段映射与硬件估算已经就位：二期只要开一个 `npm run radar:models`
 * 并把 data/models.json 填上，页面自动出现，不用改任何架构。
 *
 * 实测（2026-12-05）：
 *   限额  RateLimit-Policy: "fixed window";"api";q=500;w=300  → 500 次 / 5 分钟，无需 key
 *   字段  /api/models 列表返回 id/author/createdAt/downloads/likes/tags/pipeline_tag/library_name/gated
 *         /api/models/{id} 额外返回 safetensors.parameters（参数量直给）、cardData（license/quantization）
 */

const API = 'https://huggingface.co/api';
const TOKEN = process.env.HF_TOKEN || '';

/** 500/5min → 留一半余量，保守按 4 秒一次 */
const MIN_INTERVAL_MS = 250;

let lastCall = 0;

export async function hf(path) {
  const wait = MIN_INTERVAL_MS - (Date.now() - lastCall);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();

  const headers = { 'User-Agent': 'ai-radar-bot' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

  const res = await fetch(`${API}${path}`, { headers });
  if (res.status === 429) {
    const retry = Number(res.headers.get('retry-after') || 60);
    console.warn(`  ! HF 限速，等待 ${retry}s`);
    await new Promise((r) => setTimeout(r, retry * 1000));
    return hf(path);
  }
  if (!res.ok) throw new Error(`HF ${res.status} ${path}`);
  return res.json();
}

/** 最近创建的模型（默认 7 天窗口） */
export async function recentModels({ days = 7, limit = 200, full = true } = {}) {
  const out = [];
  const pageSize = 100;
  for (let offset = 0; offset < limit; offset += pageSize) {
    const q = new URLSearchParams({
      sort: 'createdAt',
      direction: '-1',
      limit: String(Math.min(pageSize, limit - offset)),
      ...(full ? { full: 'true' } : {}),
    });
    const batch = await hf(`/models?${q}`);
    if (!Array.isArray(batch) || batch.length === 0) break;

    const cutoff = Date.now() - days * 86400000;
    let hitOld = false;
    for (const m of batch) {
      if (new Date(m.createdAt).getTime() < cutoff) {
        hitOld = true;
        break;
      }
      out.push(m);
    }
    if (hitOld || batch.length < pageSize) break;
  }
  return out;
}

/* ───────────────────── 量化与硬件估算 ───────────────────── */

/**
 * 从 tags 与模型名推断量化方式。
 * 返回 null 表示「未标注」，而不是猜一个默认值 —— 页面上显示「未标注」比编一个安全。
 */
export function detectQuantization(model) {
  const hay = `${model.id} ${(model.tags ?? []).join(' ')}`;
  const rules = [
    [/gguf|q4_k_m|q5_k_m|q8_0/i, 'GGUF'],
    [/\bawq\b/i, 'AWQ 4-bit'],
    [/\bgptq\b/i, 'GPTQ'],
    [/\bexl2\b|\bexl3\b/i, 'EXL2'],
    [/\bmlx\b/i, 'MLX'],
    [/\bbnb|bitsandbytes\b/i, 'bitsandbytes'],
    // BF16 必须在 FP16 之前：tag 常直接写成 "bf16" / "fp16"，不带横线前缀
    [/\b(bf16|bfloat16)\b/i, 'BF16'],
    [/\b(fp16|float16)\b/i, 'FP16'],
    [/[-_]4bit\b|\bint4\b/i, 'INT4'],
    [/[-_]8bit\b|\bint8\b/i, 'INT8'],
  ];
  for (const [re, label] of rules) if (re.test(hay)) return label;
  return null;
}

/** 每参数字节数（含 KV cache 余量前的权重部分） */
const BYTES_PER_PARAM = {
  'GGUF': 0.55,        // 4-bit 量化，含少量高精度层
  'AWQ 4-bit': 0.53,
  'GPTQ': 0.55,
  'EXL2': 0.55,
  'MLX': 0.55,
  'bitsandbytes': 0.55,
  'INT4': 0.5,
  'INT8': 1.0,
  'FP16': 2.0,
  'BF16': 2.0,
};

/**
 * 显存需求下限估算。
 *
 * 公式：参数量 × 每参数字节 + KV cache 余量。
 * KV cache 与上下文长度、层数、head 数都有关，拿不到 config 时按权重量的 15% 估。
 * 这是**下限**，不是推荐值 —— 页面上必须标明，避免用户按这个数字买卡。
 */
export function estimateVram(model, { contextTokens = 8192 } = {}) {
  const params = model?.safetensors?.total;
  if (!params || !Number.isFinite(params)) return null;

  const quant = detectQuantization(model);
  const bytes = BYTES_PER_PARAM[quant] ?? 2.0; // 未标注按 BF16 估，宁可高估
  const weightsGb = (params * bytes) / 1024 ** 3;
  // 8k 上下文的 KV cache 余量：按权重 15% 粗估，上限 8GB
  const kvGb = Math.min(weightsGb * 0.15, 8);
  const totalGb = weightsGb + kvGb;

  return {
    params,
    paramsHuman: humanParams(params),
    quantization: quant,
    quantizationAssumed: quant === null,
    weightsGb: round(weightsGb),
    kvCacheGb: round(kvGb),
    minVramGb: round(totalGb),
    contextTokens,
    note: 'lower-bound', // 页面上要显示「下限估算」
  };
}

function humanParams(n) {
  if (n >= 1e12) return `${round(n / 1e12)}T`;
  if (n >= 1e9) return `${round(n / 1e9)}B`;
  if (n >= 1e6) return `${round(n / 1e6)}M`;
  return String(n);
}

function round(n, d = 1) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** 把 HF 原始对象压成本站数据表结构 */
export function toModelEntry(m) {
  const vram = estimateVram(m);
  return {
    id: m.id,
    slug: m.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
    author: m.author ?? m.id.split('/')[0],
    created_at: m.createdAt,
    last_modified: m.lastModified ?? null,
    downloads: m.downloads ?? 0,
    likes: m.likes ?? 0,
    pipeline_tag: m.pipeline_tag ?? null,
    library_name: m.library_name ?? null,
    license: m.cardData?.license ?? null,
    gated: Boolean(m.gated),
    tags: (m.tags ?? []).slice(0, 10),
    params: m.safetensors?.total ?? null,
    params_human: vram?.paramsHuman ?? null,
    quantization: vram?.quantization ?? null,
    vram: vram
      ? {
          weights_gb: vram.weightsGb,
          kv_cache_gb: vram.kvCacheGb,
          min_vram_gb: vram.minVramGb,
          context_tokens: vram.contextTokens,
          basis: vram.quantizationAssumed ? 'assumed-bf16' : 'declared-quant',
        }
      : null,
  };
}
