/**
 * 读取实测数据。
 *
 * 为什么单独一个模块：Astro 会把 `getStaticPaths` 提取到独立 chunk 执行，
 * 同文件里定义的非导出函数在那一刻不可见 —— 会导致
 * `loadLab is not defined`。抽出来 import 就没这个问题。
 */
import fs from 'node:fs';
import path from 'node:path';

export interface LabSnapshot {
  probed_at: string;
  ok: boolean;
  phase?: string | null;
  elapsed_ms?: number;
  real_tool_count: number | null;
  schema_bytes: number | null;
  approx_tokens: number | null;
  error?: string | null;
}

/** 单个工具的详情，来自 tools/list 的原始 JSON */
export interface LabToolDetail {
  name: string;
  /** 原始 description（截断到 400 字） */
  description: string;
  propCount: number;
  requiredCount: number;
  /** 参数明细，用于渲染「必填哪些」 */
  params?: { name: string; type: string; required: boolean; desc: string | null }[];
  /** 这一个工具单独的 o200k_base token 数 */
  tokens: number | null;
}

export interface LabSample {
  slug: string;
  repo: string;
  ok: boolean;
  phase?: string | null;
  probed_at: string;
  first_probed_at?: string;
  probe_count?: number;
  elapsed_ms: number;
  serverInfo?: { name: string | null; version: string | null; protocolVersion: string | null } | null;
  real_tool_count: number | null;
  real_tool_names?: string[];
  /** v2 探针新增：每工具的描述、参数与单工具 token */
  real_tool_details?: LabToolDetail[];
  readme_tool_count: number | null;
  schema_bytes: number | null;
  approx_tokens: number | null;
  command?: string;
  error?: string | null;
  stderr?: string;
  notes?: string | null;
  /** 英文版踩坑提示，英文页读这个字段（中文页读 notes） */
  notes_en?: string | null;
  history?: LabSnapshot[];
}

/** slug → 实测数据（按项目永久保留，复测原地更新） */
export function loadLab(): Map<string, LabSample> {
  const dir = path.join(process.cwd(), 'data', 'lab');
  const map = new Map<string, LabSample>();
  if (!fs.existsSync(dir)) return map;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as LabSample;
      if (s?.slug) map.set(s.slug, s);
    } catch {
      // 坏文件跳过，不影响其它项目
    }
  }
  return map;
}

/** 某个项目是否测过 */
export function hasProbe(slug: string): boolean {
  return fs.existsSync(path.join(process.cwd(), 'data', 'lab', `${slug}.json`));
}

/**
 * 今日完成真机握手的项目数。
 *
 * 与 /lab/ 页面的「今日新测」同源（data/lab.json 的 todayProbed），
 * 首页统计行直接引用它 —— 两个页面各算一套必然对不上，这正是读者误读的来源。
 */
export function todayProbedCount(): number {
  try {
    const f = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'lab.json'), 'utf8'));
    // 2026-12-31：不再依赖会过期的 lab.json.todayProbed（上次重建快照），改为按当天日期实时算
    const today = new Date().toISOString().slice(0, 10);
    return (f?.samples ?? []).filter((s: any) => s?.ok && String(s.probed_at ?? '').slice(0, 10) === today).length;
  } catch {
    return 0;
  }
}
