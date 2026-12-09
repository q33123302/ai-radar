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
import { projects, localized, indexable, thinContent, mcpStrength, probeOf } from './registry';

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
 * 只看 category 太粗：`media` 里同时躺着视频剪辑、语音识别、3D 建模、文档转换。
 * 只看「共享一个标签」也不够：自动生成曾经产出
 *   `/vs/forma-vs-nuclear/`（3D 建模引擎 vs 音乐播放器）
 *   `/vs/spree-vs-trek/`（无头电商 vs 旅行规划器）
 *   `/vs/n8n-vs-worldmonitor/`（工作流引擎 vs 地缘政治大屏）
 * 这类跨品类随机配对是 Google 打击 Scaled Content Abuse 的头号靶子。
 *
 * 现在要求三者同时成立：
 *   1. 双方都是**真 MCP**（mcpStrength ≥ 2）—— 排除音乐播放器、电商框架
 *   2. 同 category
 *   3. 至少共享一个标签
 */
function sameKind(a: Project, b: Project): boolean {
  if (mcpStrength(a) < 2 || mcpStrength(b) < 2) return false;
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

/**
 * 人工核准的对比页白名单。
 *
 * 自动两两配对会产出跨领域硬凑组合（dbhub-vs-korean-law-mcp、
 * ghidra-mcp-vs-homebutler 之类），它们对用户没有比较价值，却各自占用
 * 一个索引名额并拉低整站质量分。所以改成：只有这里列出的、真正属于
 * 同一使用场景的同级竞品，才允许生成 /vs/ 页面。
 *
 * 新增对比页的流程：先在 SERP 确认这对产品真的有对比搜索意图，
 * 再把这个 slug 加进白名单 —— 不要按分类自动生成。
 */
export const VS_WHITELIST = [
  'playwright-mcp-vs-chrome-devtools-mcp',
] as const;

/** 只返回白名单内的配对（供页面与 sitemap 共用） */
export function approvedVsPairs(): VsPair[] {
  const allow = new Set<string>(VS_WHITELIST);
  return vsPairs().filter((p) => allow.has(p.slug));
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

  /**
   * 工具数用实测值优先。
   * README 声明经常不准（github-mcp-server 声明 97 实际 26），
   * 而对比页是用来做选型决策的 —— 拿声明值比等于误导。
   * 没有实测的才退回 registry 的 tool_count。
   */
  const toolsOf = (p: Project) => {
    const real = probeOf(p)?.real_tool_count;
    if (typeof real === 'number') return `${real} ✓`;
    return p.tool_count != null ? String(p.tool_count) : '—';
  };

  return [
    row('stars', fmtNum(a.metrics.stars), fmtNum(b.metrics.stars)),
    row('license', lic(a), lic(b)),
    row('transport', (a.transport ?? []).join(' / ') || '—', (b.transport ?? []).join(' / ') || '—'),
    row('clients', String((a.clients ?? []).length || '—'), String((b.clients ?? []).length || '—')),
    row('tools', toolsOf(a), toolsOf(b)),
    row('key', a.security.needs_api_key ? labels.yes : labels.no, b.security.needs_api_key ? labels.yes : labels.no),
    row('local', a.security.runs_local ? labels.yes : labels.no, b.security.runs_local ? labels.yes : labels.no),
    row('updated', `${daysSince(a.metrics.pushed_at)}d`, `${daysSince(b.metrics.pushed_at)}d`),
  ];
}
