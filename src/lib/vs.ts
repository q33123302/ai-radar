/**
 * 对比页（X vs Y）生成规则与数据。
 *
 * 为什么改这条：`/t/esp32/`、`/t/docx/` 这类标签页几乎没有搜索意图，
 * 纯占抓取预算。而「X vs Y」是开发者选型时的真实搜法，对比维度也正好是我们
 * registry 里有的一手数据（star、协议、客户端、传输、工具数、配置块），
 * 不需要编造评测就能给出有用的对比。
 *
 * 生成约束（防止又造出一批空心页）：
 *   1. 同一 category 内组合 —— 跨类比较没有意义
 *   2. 双方都必须是 tier A 且有一手摘要
 *   3. 每类只取 star 前 3，两两配对（每类最多 3 对）
 *   4. 必须在两站之间至少有一项实质差异（工具数/传输/客户端/协议），否则不值得单独成页
 */
import type { Project } from './registry';
import { projects, localized, indexable, thinContent } from './registry';

export interface VsPair {
  a: Project;
  b: Project;
  slug: string;
  category: string;
}

/** 用于 URL 的短名：去掉 owner，只留仓库名 */
function shortName(p: Project): string {
  return (p.repo.full_name.split('/')[1] ?? p.slug).toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/**
 * 是否算「同类」。
 *
 * 只看 category 太粗：`media` 里同时躺着视频剪辑、语音识别、3D 建模、文档转换，
 * 两两配对会得到 `autoclip vs editor` 这种毫无意义的对比页（用户实测已经指出过
 * 同类替代推荐错配的同一个问题）。所以要求**同分类且至少共享一个标签**。
 */
function sameKind(a: Project, b: Project): boolean {
  if (a.category !== b.category) return false;
  const ta = new Set((a.tags ?? []).map((t) => t.toLowerCase()));
  return (b.tags ?? []).some((t) => ta.has(t.toLowerCase()));
}

/** 两个项目是否有值得单独成页的实质差异 */
function worthComparing(a: Project, b: Project): boolean {
  if (a.tool_count !== b.tool_count) return true;
  if ((a.repo.license ?? '') !== (b.repo.license ?? '')) return true;
  if ((a.transport ?? []).join(',') !== (b.transport ?? []).join(',')) return true;
  if ((a.clients ?? []).join(',') !== (b.clients ?? []).join(',')) return true;
  if (a.security.needs_api_key !== b.security.needs_api_key) return true;
  // star 差 2 倍以上也算（选型时常看热度）
  const small = Math.min(a.metrics.stars, b.metrics.stars) || 1;
  if (Math.max(a.metrics.stars, b.metrics.stars) / small >= 2) return true;
  return false;
}

export function vsPairs(): VsPair[] {
  const byCat = new Map<string, Project[]>();
  for (const p of projects()) {
    if (p.gate.tier !== 'A') continue;
    if (!indexable(p, 'zh')) continue;
    if (thinContent(localized(p.slug, 'zh'))) continue;
    const arr = byCat.get(p.category) ?? [];
    arr.push(p);
    byCat.set(p.category, arr);
  }

  const out: VsPair[] = [];
  const seen = new Set<string>();

  for (const [category, list] of byCat) {
    const top = list.sort((x, y) => y.metrics.stars - x.metrics.stars).slice(0, 3);
    for (let i = 0; i < top.length; i++) {
      for (let j = i + 1; j < top.length; j++) {
        const a = top[i];
        const b = top[j];
        if (!sameKind(a, b)) continue;
        if (!worthComparing(a, b)) continue;
        // 短的放前面，保证同一对只有一种写法
        const [x, y] = shortName(a) <= shortName(b) ? [a, b] : [b, a];
        const slug = `${shortName(x)}-vs-${shortName(y)}`;
        if (seen.has(slug)) continue;
        seen.add(slug);
        out.push({ a: x, b: y, slug, category });
      }
    }
  }

  return out.sort((m, n) => m.slug.localeCompare(n.slug));
}

/* ───────────────── 对比维度 ───────────────── */

export interface CompareRow {
  key: string;
  a: string;
  b: string;
  /** 是否构成实质差异（用于高亮） */
  differs: boolean;
}

function fmtNum(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/** 距最近一次提交的天数 */
function daysSince(iso: string): number {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

export function compareRows(a: Project, b: Project, labels: Record<string, string>): CompareRow[] {
  const row = (key: string, va: string, vb: string): CompareRow => ({
    key,
    a: va,
    b: vb,
    differs: va !== vb,
  });

  const lic = (p: Project) => (p.repo.license && p.repo.license !== 'NOASSERTION' ? p.repo.license : '—');

  return [
    row('stars', fmtNum(a.metrics.stars), fmtNum(b.metrics.stars)),
    row('license', lic(a), lic(b)),
    row('transport', (a.transport ?? []).join(' / ') || '—', (b.transport ?? []).join(' / ') || '—'),
    row('clients', String((a.clients ?? []).length || '—'), String((b.clients ?? []).length || '—')),
    row('tools', a.tool_count != null ? String(a.tool_count) : '—', b.tool_count != null ? String(b.tool_count) : '—'),
    row('key', a.security.needs_api_key ? labels.yes : labels.no, b.security.needs_api_key ? labels.yes : labels.no),
    row('local', a.security.runs_local ? labels.yes : labels.no, b.security.runs_local ? labels.yes : labels.no),
    row('updated', `${daysSince(a.metrics.pushed_at)}d`, `${daysSince(b.metrics.pushed_at)}d`),
  ];
}
