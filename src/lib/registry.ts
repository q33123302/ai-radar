/**
 * 数据读取层：构建期读 data/registry.json 与 data/i18n/<slug>.<lang>.json。
 *
 * 唯一真相源是 registry.json；四语摘要按项目分片存放，避免单文件膨胀到几 MB
 * 后每次构建都要整体解析。
 *
 * 索引规则（防薄内容，见 README）：
 *   tier A  → 四语全页，进 sitemap
 *   tier B  → 中文/英文进 sitemap；日文/韩文 noindex,follow（GSC 有展现后再转正）
 *   tier C  → 不生成页面（构建期直接跳过）
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Lang } from '../i18n/site';

const ROOT = path.resolve(process.cwd());
const DATA = path.join(ROOT, 'data');
const REGISTRY = path.join(DATA, 'registry.json');
const I18N_DIR = path.join(DATA, 'i18n');

export type Tier = 'A' | 'B' | 'C';
export type Client = 'claude-desktop' | 'cursor' | 'vscode' | 'cli' | 'cline' | 'windsurf';

export interface Project {
  id: number;
  slug: string;
  kind: 'mcp-server' | 'agent-skill' | 'ai-tool';
  repo: {
    full_name: string;
    html_url: string;
    homepage?: string;
    default_branch: string;
    license: string | null;
    language: string | null;
    size_kb: number;
  };
  metrics: {
    stars: number;
    forks: number;
    open_issues: number;
    created_at: string;
    pushed_at: string;
    archived: boolean;
    fork: boolean;
  };
  gate: { passed: boolean; score: number; tier: Tier; reasons: string[] };
  category: string;
  tags: string[];
  clients: Client[];
  transport: string[];
  security: {
    needs_api_key: boolean | null;
    runs_local: boolean | null;
    network_access: boolean | null;
    needs_root: boolean | null;
  };
  install: {
    commands: { label: string; cmd: string }[];
    configs: { client: string; format: string; snippet: string }[];
  };
  /** README 里能数出的 tool 数；null = 未标注（组合器的 Token 估算靠它，不编） */
  tool_count: number | null;
  i18n_status: Partial<Record<Lang, 'ok' | 'stale' | 'failed'>>;
  first_seen: string;
  last_seen: string;
}

export interface LocalizedText {
  slug: string;
  lang: Lang;
  one_liner: string;
  problem: string;
  features: string[];
  source_quote: string;
  quality?: { overlap_with_source?: number; review?: string };
}

export interface Registry {
  schema: number;
  generated_at: string;
  counts: { total: number; tier_a: number; tier_b: number; pending: number };
  projects: Project[];
}

let cached: Registry | null = null;

export function registry(): Registry {
  if (cached) return cached;
  if (!fs.existsSync(REGISTRY)) {
    // 空数据也能构建：CI 首跑、本地起站都不该因为缺数据而炸。
    cached = {
      schema: 1,
      generated_at: new Date().toISOString(),
      counts: { total: 0, tier_a: 0, tier_b: 0, pending: 0 },
      projects: [],
    };
    return cached;
  }
  cached = JSON.parse(fs.readFileSync(REGISTRY, 'utf8')) as Registry;
  return cached;
}

/** 只返回会生成页面的项目（tier C 直接排除） */
export function projects(): Project[] {
  return registry().projects.filter((p) => p.gate.passed && p.gate.tier !== 'C');
}

export function projectBySlug(slug: string): Project | undefined {
  return projects().find((p) => p.slug === slug);
}

const i18nCache = new Map<string, LocalizedText | null>();

/** 缺某语摘要时返回 null —— 页面据此退回中文并标 noindex */
export function localized(slug: string, lang: Lang): LocalizedText | null {
  const key = `${slug}.${lang}`;
  if (i18nCache.has(key)) return i18nCache.get(key)!;
  const file = path.join(I18N_DIR, `${slug}.${lang}.json`);
  let value: LocalizedText | null = null;
  if (fs.existsSync(file)) {
    try {
      value = JSON.parse(fs.readFileSync(file, 'utf8')) as LocalizedText;
    } catch {
      value = null;
    }
  }
  i18nCache.set(key, value);
  return value;
}

/**
 * 该语言的这一页是否允许被索引。
 * 三条规则叠加，任一不满足即 noindex。
 */
export function indexable(p: Project, lang: Lang): boolean {
  if (p.gate.tier === 'A') return true;
  // tier B：日/韩默认 noindex，等 GSC 有展现再改 gate.tier 转正
  if (lang === 'ja' || lang === 'ko') return false;
  return true;
}

/**
 * 薄页兜底：正文去重后不足阈值 → 不索引。
 *
 * 阈值按语种给，不按字符数一刀切：中文/日文/韩文一个汉字承载的信息量约等于
 * 英文 2 个字符，用同一个阈值会把正常的中文摘要全判成薄页。
 *
 * 72 / 180 是实测调下来的：一条合格的摘要 = 一句话（约 20 字）+ 问题说明（约 30 字）
 * + 3 个功能点（约 25 字）≈ 75 字，卡 80 会把刚好合格的判死（xerj 76 字就被误杀）。
 */
export function thinContent(text: LocalizedText | null): boolean {
  if (!text) return true;
  const body = [text.one_liner, text.problem, ...(text.features ?? [])].join('');
  const n = body.replace(/\s+/g, '').length;
  const min = text.lang === 'en' ? 180 : 72;
  return n < min;
}

export function byCategory(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    const list = map.get(p.category) ?? [];
    list.push(p);
    map.set(p.category, list);
  }
  return new Map([...map.entries()].sort((a, b) => b[1].length - a[1].length));
}

export function byClient(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    for (const c of p.clients) {
      const list = map.get(c) ?? [];
      list.push(p);
      map.set(c, list);
    }
  }
  return new Map([...map.entries()].sort((a, b) => b[1].length - a[1].length));
}

export function byTag(): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects()) {
    for (const t of p.tags) {
      const list = map.get(t) ?? [];
      list.push(p);
      map.set(t, list);
    }
  }
  return map;
}

export interface DailyFile {
  date: string;
  added: string[];
  highlights: { slug: string; reason: string }[];
}

export function dailyDates(): string[] {
  const dir = path.join(DATA, 'daily');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => f.replace('.json', ''))
    .sort()
    .reverse();
}

export function daily(date: string): DailyFile | null {
  const file = path.join(DATA, 'daily', `${date}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as DailyFile;
}

export function projectsOfDaily(date: string): Project[] {
  const d = daily(date);
  if (!d) return [];
  const all = new Map(projects().map((p) => [p.slug, p]));
  return d.added.map((s) => all.get(s)).filter(Boolean) as Project[];
}

/**
 * 同分类的其它项目，用于详情页内链（防孤岛）。
 *
 * 只按 category 匹配会错配：`pascalorg/editor`（3D 建筑建模）归在 media 下，
 * 结果推荐的同类是视频剪辑、语音识别、文档工具。改成**共同标签优先**，
 * 同分类只作为兜底，再按 star 排。
 */
export function siblings(p: Project, limit = 3): Project[] {
  const own = new Set(p.tags ?? []);
  return projects()
    .filter((x) => x.slug !== p.slug)
    .map((x) => ({
      x,
      shared: (x.tags ?? []).filter((t) => own.has(t)).length,
      sameCat: x.category === p.category ? 1 : 0,
    }))
    .filter((s) => s.shared > 0 || s.sameCat === 1)
    .sort((a, b) => b.shared - a.shared || b.sameCat - a.sameCat || b.x.metrics.stars - a.x.metrics.stars)
    .slice(0, limit)
    .map((s) => s.x);
}
