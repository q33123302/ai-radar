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
  readme_tool_count: number | null;
  schema_bytes: number | null;
  approx_tokens: number | null;
  command?: string;
  error?: string | null;
  stderr?: string;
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
