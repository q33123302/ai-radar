/**
 * 补录指定仓库（不依赖 GitHub Search 命中）。
 *
 * 背景：fetch.mjs 只做 GitHub Search，很多高热度 Skill / MCP 仓库
 * 不会出现在搜索窗口（topic 不在查询词里 / 推送时间久）。它们从来
 * 进不了 candidates.json，enrich 自然也覆盖不到。
 *
 * 本脚本做两件事：
 *   1. 把 TARGETS 补进 candidates.json（若不在）
 *   2. 直接抓 GitHub 元数据 + README，写成 enriched 条目（若不在）
 *
 * 顺序要求：必须跑在 fetch.mjs 之后（否则 candidates 被重写）、
 * enrich.mjs 之前（enrich 从 candidates 读，会补抓 README）。
 *
 * 幂等：任意一侧已存在就跳过。
 */
import path from 'node:path';
import {
  gh, readJson, writeJson, flushEtags, stripBadges, extractConfig,
  extractToolCount, detectClients, detectSecurity, detectTransport,
  detectCategory, slugify, DATA,
} from './lib.mjs';
import { fetchDocsBundle } from './enrich-docs.mjs';

const CANDIDATES = path.join(DATA, 'candidates.json');
const ENRICHED = path.join(DATA, 'enriched.json');

/**
 * 补录名单 —— 前端 / UI 设计 Agent Skill 高热搜仓库（2026-12-16）。
 * 改这一行即可换批次。
 */
const TARGETS = [
  'Nutlope/hallmark',
  'nextlevelbuilder/ui-ux-pro-max-skill',
  'Leonxlnx/taste-skill',
  'oso95/scroll-world',
  'jakubkrehel/skills',
  'zarazhangrui/frontend-slides',
  'cathrynlavery/diagram-design',
  'tt-a1i/archify',
  'JCodesMore/ai-website-cloner-template',
  'google-labs-code/stitch-skills',
  // 2026-12-16 批次二：高热搜 MCP 服务器
  'oraios/serena',
  'wonderwhy-er/DesktopCommanderMCP',
  'czlonkowski/n8n-mcp',
  'cloudflare/mcp-server-cloudflare',
  // 2026-12-16 批次三：3D 建模 / 性能优化 / 技能 / 本地工具 MCP
  'wrong-nebula/sculta',
  'EL4CTEO/fast-anything',
  'DeadInternetStudios/100x-engineer-skill',
  'INK-Q/agy-fast',
  'sol1560/Captae',
  // 2026-12-17 批次（Hermes 每日热榜）
  'xikhar/papercraft',
  'doorlessai/explainer-video',
  'xikhar/pixelcore',
  'QwinkleTee/fastsh',
  'danielwh2/sprite-stacking',
  // 2026-12-17 批次二（用户名单）
  'sybil-solutions/skill-distill',
  'scrolltide/ai-studio-skill',
  'lymvista/DeskDive',
  'maobao-ai/banana3-25d-parallax',
  'mikutyan4/P-Accept',
  // 2026-12-17 批次三（逆向专题）
  'JuneYaooo/rea-video',
  'rehan-remade/universal-modder',
  'SimoneAvogadro/android-reverse-engineering-skill',
  'Minglink/dsh-infinite-gen-5',
  'sai2fast/zword',
  'zhizhuodemao/js-reverse-mcp',
  'vmoranv/jshookmcp',
  'Zfinix/eleven',
  'morluto/rea',
  'angusdevgo/Seep-Reverse-Lab',
  // 2026-12-18：/skills/open-design 精准 301 的承接项目（原 /skills 旧页曾排名第 1）
  'nexu-io/open-design',
  // 2026-12-18 今日热榜（Hermes 15:45 选品；bla 已在库，补实测）
  'xikhar/papercraft',
  'ibelick/skills',
  'xikhar/pixelcore',
  'mikutyan4/P-Accept',
  // 2026-12-18 候选池补充（Hermes 同日核验过的 MCP 候选）
  'Belluxx/sharp-search',
  'anomalyco/baku',
  'hejingzhouai/geminidock',
  'StanislavV01/pdfctx',
  'HyunSeob/droidpod',
  // 2026-12-19 今日热榜（Hermes 15:58 选品）
  'LewisOrton/tailremote',
  '51bodila/quant-trading-math',
  'Misakago/langcore-live2d-studio',
  'nexu-io/opentv',
  'petergpt/cpp-3d-styles',
  // 2026-12-20 今日热榜（Hermes 12:25 补跑）
  'Bndrwe/bob',
  'DeadInternetStudios/unslop-godot',
  'cayden970207/nb3-pixel-character-craft',
  // 2026-12-20 每日 3-5 个实测：补选近期热门 MCP 候选
  'msmahdinejad/iran-bourse-mcp',
  'alphadl/mesh-repair-mcp',
  'yyexee/ai-stock-screener',
  'es-ine/mcp',
  // 2026-12-21 今日热榜（Hermes 15:01）+ 每日 3-5 个实测候选
  'sybil-solutions/inference-optimisation-skill',
  'poliucode/antigravity-codex-mcp',
  'Tonyzedginidze/svgdiagram',
  'kasonye/browser-pilot',
  'xsser/agx',
  'sahenjp/mekiki',
  'ThinkFlowLab/openSkydive',
  // 2026-12-21 候补
  'xiaoguo123456/qc-meteo',
  'Elfonie/TypePatchLLM',
  'kevinke1203/a-share-mcp',
  'qiao/openpiano',
  'AmajinXLab/gemini-pc-agent',
  'ConnectChats/ConnectChats',
  // 2026-12-22 今日热榜（Hermes 13:37）+ 每日 3-5 个实测候选
  'erkamyaman/rust-anything',
  'PopostAI/popost',
  'openai/mcpfs',
  // 2026-12-22 每日 3-5 个实测：MCP 候选
  'Softeria/ms-365-mcp-server',
  'datalayer/jupyter-mcp-server',
  'sirkirby/unifi-mcp',
  'xyTom/coding-tools-mcp',
  'classfang/ssh-mcp-server',
  'codepawl/crucible',
  // 2026-12-23 今日热榜（Hermes 12:39）+ 每日 3-5 个实测候选
  'TiElixir/blender-anything',
  'Mcp-Brasil/mcp-brasil',
  'arabold/docs-mcp-server',
  'containers/kubernetes-mcp-server',
  'bitbonsai/mcpvault',
  'akfamily/aktools',
  'qdrant/mcp-server-qdrant',
  'brave/brave-search-mcp-server',
  // 2026-12-24 今日热榜（Hermes 12:36）+ 每日 3-5 个实测候选
  'scrolltide/ai-studio-skill',
  'nickclyde/duckduckgo-mcp-server',
  'akfamily/aktools',
  'OpenOSINT/OpenOSINT',
  'zhangxiangliang/stock-api',
  // 2026-12-25 今日热榜（Hermes 13:26）+ 每日 3-5 个实测候选
  'zhenbai123/GPT-code-video-skills',
  'forguse/ref-to-pptx-skill',
  'silverstein/minutes',
  'Flux159/mcp-server-kubernetes',
  'awdr74100/figwright',
  'A9T9/RPA',
  'Taxuspt/garmin_mcp',
  // 2026-12-28 今日实测（3 个 MCP）
  'context-dot-dev/blood-browser',
  'lgazo/drawio-mcp-server',
  'vshulcz/deja-vu',
];

function normalizeRepo(r) {
  return {
    id: r.id,
    full_name: r.full_name,
    slug: slugify(r.full_name),
    kind: 'mcp-server',
    html_url: r.html_url,
    homepage: r.homepage ?? '',
    default_branch: r.default_branch ?? 'main',
    license: r.license?.spdx_id ?? null,
    language: r.language ?? null,
    size_kb: r.size ?? 0,
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    open_issues: r.open_issues_count ?? 0,
    created_at: r.created_at,
    pushed_at: r.pushed_at,
    topics: r.topics ?? [],
    description: r.description ?? '',
    is_new: true,
  };
}

const cand = readJson(CANDIDATES, { items: [] });
const enriched = readJson(ENRICHED, { items: [] });

const candNames = new Set((cand.items ?? []).map((x) => x.full_name.toLowerCase()));
const enrNames = new Set((enriched.items ?? []).map((x) => x.full_name.toLowerCase()));

let addedCand = 0;
let addedEnr = 0;

for (const full of TARGETS) {
  const key = full.toLowerCase();
  let c = (cand.items ?? []).find((x) => x.full_name.toLowerCase() === key);

  if (!c) {
    const { data: repo } = await gh(`/repos/${full}`, { useCache: true });
    if (!repo?.id) {
      console.log(`  ✗ 仓库不存在或 API 失败: ${full}`);
      continue;
    }
    c = normalizeRepo(repo);
    cand.items.push(c);
    candNames.add(key);
    addedCand++;
    console.log(`  + candidates: ${full}  ★${c.stars}`);
  }

  if (enrNames.has(key)) {
    console.log(`  = enriched 已存在: ${full}`);
    continue;
  }

  const { data: rd } = await gh(`/repos/${full}/readme`, { useCache: true });
  const raw = rd?.content ? Buffer.from(rd.content, rd.encoding ?? 'base64').toString('utf8') : '';
  const clean = stripBadges(raw);
  const parsed = extractConfig(raw);

  let docs = null;
  try { docs = await fetchDocsBundle(c); } catch { docs = null; }

  enriched.items.push({
    ...c,
    readme_len: clean.length,
    readme_sha: rd?.sha ?? null,
    readme_head: clean.slice(0, 4000),
    configs: parsed.configs,
    commands: parsed.commands,
    tool_count: extractToolCount(raw),
    clients: detectClients(raw, parsed),
    security: detectSecurity(raw, parsed),
    transport: detectTransport(raw, parsed),
    category: detectCategory(c.topics, c.description),
    docs,
    skipped: false,
  });
  addedEnr++;
  console.log(`  + enriched: ${full}  ★${c.stars}  readme=${clean.length}  configs=${parsed.configs.length}  docs=${docs?.docs_sources?.length ?? 0}`);
}

if (addedCand > 0) writeJson(CANDIDATES, { ...cand, generated_at: new Date().toISOString() });
if (addedEnr > 0) writeJson(ENRICHED, { ...enriched, generated_at: new Date().toISOString() });
flushEtags();

console.log(`\n完成：candidates +${addedCand} · enriched +${addedEnr}`);
