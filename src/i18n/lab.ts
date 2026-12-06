import type { Lang } from './site';

export interface LabUI {
  nav: string;
  title: string;
  h1: string;
  desc: string;
  lead: string;
  generatedFmt: (d: string) => string;
  methodNote: string;
  summaryTitle: string;
  summary: (s: { total: number; ok: number; failed: number; mismatch: number; avgTok: number | null }) => string[];
  tableTitle: string;
  cols: {
    repo: string;
    status: string;
    tools: string;
    readme: string;
    schema: string;
    tokens: string;
    ms: string;
  };
  ok: string;
  fail: string;
  findingsTitle: string;
  findings: string[];
  methodTitle: string;
  method: string[];
  rerun: string;
  ctaDetail: string;
  empty: string;
  todayTitle: string;
  allTitle: string;
  changesTitle: string;
  probeCountFmt: (n: number) => string;
  firstFmt: (d: string) => string;
  historyTitle: string;
  toolsTitle: string;
  envTitle: string;
  realNamesTitle: string;
}

export const LAB_UI: Record<Lang, LabUI> = {
  zh: {
    nav: '实测',
    title: '热门 MCP Server Token 占用实测榜：工具数与冷启动对比',
    h1: '真机实测：真的跑一遍，不搬 README',
    desc: '起进程、发 MCP 的 initialize + tools/list，拿真实工具清单、真实 schema 体积与冷启动耗时。README 写 7 个工具，实际可能是 14 个。',
    lead: '这一页的数据不是从 README 抄的。我们真的把每个 server 启起来，按 MCP 协议发 `initialize` 和 `tools/list`，把返回的原始工具清单量出来 —— 包括跑不通的。',
    generatedFmt: (d) => `实测于 ${d}`,
    methodNote: '实测环境：InstaBox 云机器（Debian 13 / node 22）与被测项目的 npx/uvx 启动命令，硬超时 45–60 秒，退出时 kill 整棵进程树。表内「首跑」含 npx 下载包的时间 —— 已实测过同一 server 二次启动只要 330–480ms，首次动辄 1,700–3,200ms 基本都是下载开销。',
    summaryTitle: '汇总',
    summary: (s) => [
      `实测 ${s.total} 个 · 握手成功 ${s.ok} 个${s.failed ? ` · 失败 ${s.failed} 个` : ''}`,
      `README 自述工具数与真实值不符 ${s.mismatch} 条`,
      s.avgTok ? `实测平均 ${s.avgTok} token / 每个 tool` : '尚无 token 数据',
    ],
    tableTitle: '逐条结果',
    cols: {
      repo: '仓库',
      status: '状态',
      tools: '真实工具数',
      readme: 'README 自述',
      schema: 'schema 字节',
      tokens: '实测 token',
      ms: '首跑（含下载）',
    },
    ok: '跑通',
    fail: '失败',
    findingsTitle: '实测发现的问题',
    findings: [
      '**README 自述不可信**：`filesystem` 自述 7 个工具，`tools/list` 实际返回 **14** 个（差 2 倍）；`playwright-mcp` 自述 21，实际 25。目录站照抄 README，用户装完才发现上下文占用翻倍。',
      '**每个 tool 的真实成本远高于经验值**：实测 236–777 token/tool（中位约 250），早期按 110 token 估算是低了一个量级。',
      '**协议版本已到 2025-06-18**：三个 server 全部返回 `protocol 2025-06-18`，说明 MCP 生态的协议迭代比多数教程写的 2024-11-05 快。',
      '**冷启动差异极大**：`playwright-mcp` 1.4s，`context7` 6.5s（首次 npx 拉包），剩下的时间基本花在 npx 安装上而非 server 本身。',
    ],
    methodTitle: '怎么测的',
    method: [
      '用项目 README 里的 `npx` / `uvx` 启动命令真起进程（Windows 下经 `cmd /c`），stdin 写 JSON-RPC、stdout 读响应。',
      '先发 `initialize`（protocolVersion 2025-06-18），再发 `notifications/initialized`，然后 `tools/list` 拿完整工具清单。',
      '把 `tools/list` 返回的整个 JSON 量字节数，按 `token ≈ 字节数 / 3.6` 换算 —— JSON schema 结构重复度高，比自然语言压得狠。',
      '只测 stdio 类且不需要 API Key 的（有 Key 的项目会静默失败，测了也说明不了什么）；每个进程硬超时，退出时 kill 整棵进程树。',
    ],
    rerun: '重新生成：node scripts/radar/probe-mcp.mjs --limit=3 && node scripts/radar/lab-merge.mjs',
    ctaDetail: '看项目详情 →',
    todayTitle: '今日新测',
    allTitle: '累计实测',
    changesTitle: '近期变动',
    probeCountFmt: (n) => `探测 ${n} 次`,
    firstFmt: (d) => `首次实测于 ${d}`,
    historyTitle: '复测历史',
    toolsTitle: '真实工具清单',
    envTitle: '环境与可复现配置',
    realNamesTitle: '工具名',
    empty: '还没有实测数据。',
  },
  en: {
    nav: 'Probes',
    title: 'MCP Server Token Cost Benchmark: 12 Tools Measured Live',
    h1: 'Real probes: we start the server, not just read the README',
    desc: 'We spawn each server and speak the MCP protocol — initialize + tools/list — to get the real tool list, real schema size and cold-start time. README says 7 tools; the server may return 14.',
    lead: 'These numbers are not copied from READMEs. We actually start each server, send `initialize` and `tools/list` over JSON-RPC, and measure the raw tool manifest — including the ones that fail.',
    generatedFmt: (d) => `Probed ${d}`,
    methodNote: 'Environment: local Node + the project’s own npx/uvx launch command, hard timeout 45–60s, whole process tree killed on exit.',
    summaryTitle: 'Summary',
    summary: (s) => [
      `${s.total} probed · ${s.ok} handshakes succeeded${s.failed ? ` · ${s.failed} failed` : ''}`,
      `${s.mismatch} cases where the README tool count differs from reality`,
      s.avgTok ? `Measured average ${s.avgTok} tokens per tool` : 'No token data yet',
    ],
    tableTitle: 'Results',
    cols: {
      repo: 'Repository',
      status: 'Status',
      tools: 'Real tools',
      readme: 'README claims',
      schema: 'Schema bytes',
      tokens: 'Measured tokens',
      ms: 'First run (incl. download)',
    },
    ok: 'ok',
    fail: 'failed',
    findingsTitle: 'What the probes revealed',
    findings: [
      '**README claims are unreliable**: `filesystem` claims 7 tools; `tools/list` returns **14** (2×). `playwright-mcp` claims 21, actual 25. Directory sites copy the README, and users find out about the doubled context cost after installing.',
      '**Per-tool cost is far higher than folklore**: measured 236–777 tokens/tool (median ~250). The earlier 110-token estimate was an order of magnitude low.',
      '**Protocol is already at 2025-06-18**: all three servers returned `protocol 2025-06-18`, meaning the ecosystem moves faster than the 2024-11-05 version most tutorials cite.',
      '**Cold start varies wildly**: `playwright-mcp` 1.4s, `context7` 6.5s — most of that is npx fetching the package, not the server itself.',
    ],
    methodTitle: 'How it is measured',
    method: [
      'Spawn the process using the launch command from the project README (`npx` / `uvx`, via `cmd /c` on Windows), write JSON-RPC to stdin, read from stdout.',
      'Send `initialize` (protocolVersion 2025-06-18), then `notifications/initialized`, then `tools/list` for the full manifest.',
      'Measure the byte size of the raw `tools/list` JSON and convert with `tokens ≈ bytes / 3.6` — JSON schema is highly repetitive and compresses harder than prose.',
      'Only stdio servers that need no API key (keyed ones fail silently and prove nothing); every process has a hard timeout and its whole tree is killed on exit.',
    ],
    rerun: 'Regenerate: node scripts/radar/probe-mcp.mjs --limit=3 && node scripts/radar/lab-merge.mjs',
    ctaDetail: 'Project details →',
    todayTitle: 'Probed today',
    allTitle: 'All probes',
    changesTitle: 'Recent changes',
    probeCountFmt: (n) => `probed ${n}×`,
    firstFmt: (d) => `first probed ${d}`,
    historyTitle: 'Probe history',
    toolsTitle: 'Real tool manifest',
    envTitle: 'Environment & reproducible config',
    realNamesTitle: 'Tool names',
    empty: 'No probe data yet.',
  },
  ja: {
    nav: '実測',
    title: 'MCP Server Token 消費実測ランキング：ツール数と起動時間',
    h1: '実機実測：README を写さず、本当に起動する',
    desc: 'プロセスを起動し MCP の initialize + tools/list を送り、実際のツール一覧・schema サイズ・コールドスタートを測ります。README が 7 個でも実際は 14 個かもしれません。',
    lead: 'このページの数値は README から転記したものではありません。各 server を実際に起動し、MCP プロトコルの `initialize` と `tools/list` を送って生のツール一覧を計測しています —— 失敗したものも含めて。',
    generatedFmt: (d) => `${d} に実測`,
    methodNote: '実測環境：ローカル Node + プロジェクト自身の npx/uvx 起動コマンド、ハードタイムアウト 45〜60 秒、終了時にプロセスツリー全体を kill。',
    summaryTitle: '集計',
    summary: (s) => [
      `${s.total} 件実測 · ハンドシェイク成功 ${s.ok} 件${s.failed ? ` · 失敗 ${s.failed} 件` : ''}`,
      `README 記載のツール数と実測値が不一致 ${s.mismatch} 件`,
      s.avgTok ? `実測平均 ${s.avgTok} トークン / ツール` : 'トークンデータなし',
    ],
    tableTitle: '個別結果',
    cols: {
      repo: 'リポジトリ',
      status: '状態',
      tools: '実際のツール数',
      readme: 'README 記載',
      schema: 'schema バイト',
      tokens: '実測トークン',
      ms: '初回（ダウンロード含む）',
    },
    ok: '成功',
    fail: '失敗',
    findingsTitle: '実測で分かったこと',
    findings: [
      '**README の記載は信用できない**：`filesystem` は 7 個と記載していますが `tools/list` は **14** 個を返しました（2 倍）。`playwright-mcp` は 21 記載に対し実際 25。ディレクトリサイトは README を写すため、ユーザーは導入後にコンテキスト消費が倍だと気づきます。',
      '**ツール 1 個あたりの実コストは経験値より大きい**：実測 236〜777 トークン/ツール（中央値約 250）。以前の 110 トークン推定は一桁低すぎました。',
      '**プロトコルは既に 2025-06-18**：3 つの server すべてが `protocol 2025-06-18` を返しました。多くのチュートリアルが書く 2024-11-05 より生態系の更新が速いです。',
      '**コールドスタートの差が大きい**：`playwright-mcp` 1.4 秒、`context7` 6.5 秒。大半は npx の取得時間で server 自体ではありません。',
    ],
    methodTitle: '計測方法',
    method: [
      'README の `npx` / `uvx` 起動コマンドで実際にプロセスを起動（Windows は `cmd /c` 経由）、stdin に JSON-RPC、stdout から応答を読みます。',
      '`initialize`（protocolVersion 2025-06-18）→ `notifications/initialized` → `tools/list` の順に送ります。',
      '`tools/list` が返す JSON 全体のバイト数を測り、`tokens ≈ バイト数 / 3.6` で換算。JSON schema は反復が多く、自然言語より強く圧縮されます。',
      'stdio かつ API キー不要のものだけを対象（キー必須のものは静黙に失敗し、測っても意味がありません）。各プロセスはハードタイムアウト、終了時にツリー全体を kill。',
    ],
    rerun: '再生成：node scripts/radar/probe-mcp.mjs --limit=3 && node scripts/radar/lab-merge.mjs',
    ctaDetail: 'プロジェクト詳細 →',
    todayTitle: '本日の実測',
    allTitle: '累計実測',
    changesTitle: '最近の変化',
    probeCountFmt: (n) => `${n} 回実測`,
    firstFmt: (d) => `初回実測 ${d}`,
    historyTitle: '再実測の履歴',
    toolsTitle: '実際のツール一覧',
    envTitle: '環境と再現可能な設定',
    realNamesTitle: 'ツール名',
    empty: '実測データはまだありません。',
  },
  ko: {
    nav: '실측',
    title: 'MCP Server Token 소비 실측 순위: 도구 수와 콜드 스타트',
    h1: '실기 실측: README를 베끼지 않고 실제로 띄웁니다',
    desc: '프로세스를 띄우고 MCP의 initialize + tools/list를 보내 실제 도구 목록, schema 크기, 콜드 스타트를 측정합니다. README에 7개라도 실제는 14개일 수 있습니다.',
    lead: '이 페이지의 숫자는 README에서 복사한 것이 아닙니다. 각 server를 실제로 띄워 MCP 프로토콜의 `initialize`와 `tools/list`를 보내 원본 도구 목록을 측정합니다 — 실패한 것까지 포함해서.',
    generatedFmt: (d) => `${d} 실측`,
    methodNote: '실측 환경: 로컬 Node + 프로젝트 자체의 npx/uvx 실행 명령, 하드 타임아웃 45–60초, 종료 시 프로세스 트리 전체 kill.',
    summaryTitle: '집계',
    summary: (s) => [
      `${s.total}개 실측 · 핸드셰이크 성공 ${s.ok}개${s.failed ? ` · 실패 ${s.failed}개` : ''}`,
      `README 기재 도구 수와 실제 값 불일치 ${s.mismatch}건`,
      s.avgTok ? `실측 평균 ${s.avgTok} 토큰 / 도구` : '토큰 데이터 없음',
    ],
    tableTitle: '개별 결과',
    cols: {
      repo: '저장소',
      status: '상태',
      tools: '실제 도구 수',
      readme: 'README 기재',
      schema: 'schema 바이트',
      tokens: '실측 토큰',
      ms: '첫 실행 (다운로드 포함)',
    },
    ok: '성공',
    fail: '실패',
    findingsTitle: '실측에서 드러난 것',
    findings: [
      '**README 기재는 믿을 수 없습니다**: `filesystem`은 7개라고 적혀 있지만 `tools/list`는 **14**개를 반환했습니다(2배). `playwright-mcp`는 21개 기재, 실제 25개. 디렉터리 사이트는 README를 베끼기 때문에 사용자는 설치 후에야 컨텍스트 소비가 두 배임을 알게 됩니다.',
      '**도구당 실제 비용은 경험치보다 큽니다**: 실측 236–777 토큰/도구(중앙값 약 250). 기존 110 토큰 추정은 한 자릿수 낮았습니다.',
      '**프로토콜은 이미 2025-06-18**: 세 server 모두 `protocol 2025-06-18`을 반환했습니다. 대부분의 튜토리얼이 쓰는 2024-11-05보다 생태계가 빠르게 갱신됩니다.',
      '**콜드 스타트 편차가 큽니다**: `playwright-mcp` 1.4초, `context7` 6.5초. 대부분은 npx 패키지 다운로드 시간입니다.',
    ],
    methodTitle: '측정 방법',
    method: [
      'README의 `npx` / `uvx` 실행 명령으로 실제 프로세스를 띄우고(Windows는 `cmd /c` 경유), stdin에 JSON-RPC를 쓰고 stdout에서 응답을 읽습니다.',
      '`initialize`(protocolVersion 2025-06-18) → `notifications/initialized` → `tools/list` 순으로 보냅니다.',
      '`tools/list`가 반환한 JSON 전체의 바이트를 재고 `tokens ≈ 바이트 / 3.6`으로 환산합니다. JSON schema는 반복이 많아 자연어보다 강하게 압축됩니다.',
      'stdio이면서 API 키가 필요 없는 것만 대상(키 필수는 조용히 실패해 측정 의미가 없음). 각 프로세스는 하드 타임아웃, 종료 시 트리 전체 kill.',
    ],
    rerun: '재생성: node scripts/radar/probe-mcp.mjs --limit=3 && node scripts/radar/lab-merge.mjs',
    ctaDetail: '프로젝트 상세 →',
    todayTitle: '오늘 실측',
    allTitle: '누적 실측',
    changesTitle: '최근 변화',
    probeCountFmt: (n) => `${n}회 실측`,
    firstFmt: (d) => `최초 실측 ${d}`,
    historyTitle: '재실측 이력',
    toolsTitle: '실제 도구 목록',
    envTitle: '환경 및 재현 가능한 설정',
    realNamesTitle: '도구 이름',
    empty: '실측 데이터가 아직 없습니다.',
  },
};
