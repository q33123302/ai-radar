/**
 * 四道准入门 + 打分 —— 纯函数，无 IO。
 *
 * 单独抽出来的原因：`scripts/radar/selftest.mjs` 要能直接测这套判定，
 * 而不是在测试里复制一份逻辑（复制出来的测试永远通过，等于没测）。
 * 阈值改动必须同步 /about/ 页面的公开文案。
 */

export const README_MIN = 1500;
export const DESC_MIN = 40;
export const TOPIC_RE = /mcp|agent|skill|llm|claude|cursor/i;
export const INSTALL_SECTION_RE = /##\s*(install|setup|usage|quick\s*start|getting\s*started|配置|安装|使い方|설치)/i;

export function daysSince(iso, now = Date.now()) {
  return Math.floor((now - new Date(iso).getTime()) / 86400000);
}

/** 门 1：README 完整度 */
export function gateReadme(x) {
  if ((x.readme_len ?? 0) < README_MIN) return false;
  const head = x.readme_head ?? '';
  return INSTALL_SECTION_RE.test(head) || (x.commands ?? []).length > 0;
}

/** 门 2：活跃度 */
export function gateActive(x, now = Date.now()) {
  const d = daysSince(x.pushed_at, now);
  const createdDays = daysSince(x.created_at, now);
  if (x.stars >= 20) return true;
  if (x.stars >= 5 && d <= 60) return true;
  if (createdDays <= 7 && x.stars >= 3) return true;
  return false;
}

/** 门 3：非空壳 */
/**
 * 门 3：实质内容 + **项目本身**是 AI/MCP。
 *
 * 旧版只要求 `topics 命中 mcp|agent|skill|llm 之一`，太宽 —— 实测抓进来
 * 音乐播放器、旅行规划器、无头电商、Windows 文件启动器、复古游戏机模拟器，
 * 它们都能在 topics 里塞一个泛 AI 词。
 *
 * 新手准（任一成立）：
 *   1. 仓库名里含 AI/MCP 词（按词边界，`nuclear` 不会因为叫 nuclear 就算）
 *   2. topics **前 3 位**命中核心词（说明是作者的主打标签，不是顺带写的）
 *   3. 能解析出真实的 mcpServers 配置块（最硬的证据）
 */
const NAME_AI_RE = /(^|[-_/.\s])(mcp|mcps|agent|agents|skill|skills|llm|ai|rag|claude|cursor|openai|anthropic|asr|tts|ocr|gpt|genai)([-_/.\s]|$)/i;
const CORE_TOPIC_RE = /(^|[-_])(mcp|mcps|agent|agents|agentic|llm|ai|rag|asr|tts|ocr|skill|skills|claude|openai|anthropic|gpt|genai|prompt|embedding|a2a)([-_]|$)/;

export function gateSubstance(x) {
  if ((x.description ?? '').trim().length < DESC_MIN) return false;

  // 1) 仓库名
  if (NAME_AI_RE.test(x.full_name ?? '')) return true;

  // 2) topics —— 全量检查，不是只看前 3。
  //    之前 slice(0,3) 漏掉了大量真 AI 项目：microsoft/markitdown（★202k）的 topics
  //    ["autogen","autogen-extension","langchain",...,"openai"] —— openai/autogen 都是
  //    CORE_TOPIC_RE 能命中的词，只是排在 4 位之后，前 3 条被 autogen 系列的
  //    非标准写法占满。topics 的数组顺序本身就不可靠（GitHub 按添加顺序存），
  //    只看前 3 等于给「先打了什么标签」随机判分。
  const allTopics = (x.topics ?? []).map((t) => String(t).toLowerCase());
  if (allTopics.some((t) => CORE_TOPIC_RE.test(t))) return true;

  // 3) 真实配置块比标签硬
  if ((x.configs ?? []).length > 0) return true;

  return false;
}

/** 门 4：可解析配置 */
export function gateConfig(x) {
  return (x.configs ?? []).length > 0 || (x.commands ?? []).length > 0;
}

export function score(x, now = Date.now()) {
  let s = 0;
  s += Math.min(20, Math.round((Math.min(x.readme_len ?? 0, 6000) / 6000) * 20));
  s += Math.min(25, Math.round((Math.log10(Math.max(x.stars, 1)) / 4) * 25));
  const d = daysSince(x.pushed_at, now);
  s += Math.max(0, Math.round(20 * (1 - Math.min(d, 180) / 180)));
  s += (x.configs ?? []).length > 0 ? 14 : (x.commands ?? []).length > 0 ? 8 : 0;
  if (x.license) s += 5;
  s += Math.min(10, Math.round(((x.description ?? '').length / 200) * 10));
  return Math.min(100, s);
}

/** 单条评估：返回 checks + passed + score */
export function evaluate(x, now = Date.now()) {
  const checks = {
    readme: gateReadme(x),
    active: gateActive(x, now),
    substance: gateSubstance(x),
    config: gateConfig(x),
  };
  const passed = checks.readme && checks.active && checks.substance && checks.config;
  return {
    passed,
    score: score(x, now),
    reasons: Object.entries(checks).filter(([, v]) => v).map(([k]) => k),
    checks,
  };
}

/**
 * 批量分档：当日 Top N 无条件直升 A 档。
 *
 * Top N 不看 score —— 今日最值得看的项目就是它，哪怕分数因为仓库年轻而偏低。
 * 剩下的按 score + star 双条件判 A，避免「分高但没人用」的空项目占 A 档。
 *
 * ## 索引防抖（hysteresis）
 *
 * 问题：单阈值会让边界项目反复进出 sitemap。一个 score 在 39/41 之间波动的仓库，
 * 每天在「B（索引）」和「C（不索引）」之间来回跳 —— Google 会认为站点不稳定，
 * 也会浪费抓取配额。
 *
 * 解法：进和出用两个阈值，中间留缓冲区。
 *
 *   ┌──────── 索引（A/B）────────┐
 *   0      55            70      100
 *           ↑ 出局线      ↑ 进线
 *
 * - 上次**未索引**的：要 score ≥ 70 才进来
 * - 上次**已索引**的：score 掉到 < 55 才出去
 * - 中间 [55, 70) 保持原状态不动
 *
 * `prevTier` 是上一次构建的 tier 映射（id → tier）。缺省为空时退化为单阈值行为，
 * 所以首次跑或没有历史记录时不会把项目误降级。
 */
export function assignTiers(
  items,
  { topN = 20, aMinScore = 70, aMinStars = 100, bMinScore = 40, exitScore = 55, prevTier = new Map() } = {}
) {
  const passed = items.filter((x) => x.gate.passed).sort((a, b) => b.gate.score - a.gate.score);
  const top = new Set(passed.slice(0, topN).map((x) => x.id));

  return items.map((x) => {
    if (!x.gate.passed) return { ...x, gate: { ...x.gate, tier: 'C' } };

    const score = x.gate.score;
    const prev = prevTier.get(x.id);
    const wasIndexed = prev === 'A' || prev === 'B';
    const wasTop = top.has(x.id);
    const isA = score >= aMinScore && x.stars >= aMinStars;

    // Top N 永远进 A，不受滞回影响（今日最值得看的项目）
    if (wasTop) return { ...x, gate: { ...x.gate, tier: 'A' } };

    // 立刻够 A 的直接升，不排队
    if (isA) return { ...x, gate: { ...x.gate, tier: 'A' } };

    /**
     * 缓冲区：上次已索引 → 除非跌破 exitScore，否则维持原档。
     * 这样 55–70 分区间的项目不会被单次波动踢出去。
     */
    if (wasIndexed && score >= exitScore) {
      const keep = prev === 'A' && score >= aMinScore ? 'A' : 'B';
      return { ...x, gate: { ...x.gate, tier: keep } };
    }

    // 其余按单阈值判定（新项目进来需要过 bMinScore）
    const tier = score >= bMinScore ? 'B' : 'C';
    return { ...x, gate: { ...x.gate, tier } };
  });
}

/* ───────────── 摘要幻觉校验（i18n.mjs 与 selftest 共用） ───────────── */

/**
 * source_quote 必须字面出现在 README 里。
 * 这是防「编造功能」最有效的一道机械校验：LLM 可以编一句听起来很像的话，
 * 但编不出原文里逐字存在的句子。
 */
export function quoteIsGrounded(quote, head) {
  if (!quote || quote.length < 15) return false;
  const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return norm(head ?? '').includes(norm(quote));
}

/** 摘要是否够长（按语种给阈值） */
export function summaryTooShort(oneLiner, problem, features, lang) {
  const body = [oneLiner, problem, ...(features ?? [])].join('');
  const n = body.replace(/\s+/g, '').length;
  return n < (lang === 'en' ? 200 : 80);
}
