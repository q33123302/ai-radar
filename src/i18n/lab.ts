/** 实测页四语文案。 */
import type { Lang } from './site';

export const LAB_UI: Record<
  Lang,
  {
    nav: string;
    title: string;
    desc: string;
    h1: string;
    lead: string;
    generatedFmt: (date: string) => string;
    summaryTitle: string;
    summary: (s: {
      total: number;
      fetched: number;
      withConfig: number;
      withCommands: number;
      withClients: number;
      gate4: number;
    }) => string[];
    tableTitle: string;
    cols: {
      repo: string;
      readme: string;
      configs: string;
      commands: string;
      clients: string;
      category: string;
      tools: string;
      gate4: string;
    };
    yes: string;
    no: string;
    unknown: string;
    findingsTitle: string;
    findings: string[];
    methodTitle: string;
    method: string[];
    rerun: string;
  }
> = {
  zh: {
    nav: '实测',
    title: '实测：知名 MCP server 的 README 能提取出什么',
    desc: '拿 6 个真实 MCP server 仓库的 README 跑我们自己的解析器，公开每条能提取到配置、命令、客户端标签与否。',
    h1: '实测：README 解析的真实成功率',
    lead: '这一页不是自吹。我们拿 6 个知名 MCP server 的真实 README 跑本站的解析器，把每条结果原样列出来 —— 包括失败的。',
    generatedFmt: (d) => `数据生成于 ${d}`,
    summaryTitle: '汇总',
    summary: (s) => [
      `抓取成功 ${s.fetched}/${s.total}`,
      `能提取出配置块 ${s.withConfig}/${s.fetched}`,
      `能提取出安装命令 ${s.withCommands}/${s.fetched}`,
      `能识别客户端标签 ${s.withClients}/${s.fetched}`,
      `通过门 4（可解析配置）${s.gate4}/${s.fetched}`,
    ],
    tableTitle: '逐条结果',
    cols: {
      repo: '仓库',
      readme: 'README 字符',
      configs: '配置块',
      commands: '命令',
      clients: '客户端',
      category: '分类',
      tools: 'tool 数',
      gate4: '门 4',
    },
    yes: '通过',
    no: '未通过',
    unknown: '未标注',
    findingsTitle: '这次实测暴露的问题',
    findings: [
      '`CODE_BLOCK` 正则在模块级共享时 `lastIndex` 不复位，第 4 个仓库起会静默漏抓所有配置块。单测只调一次永远发现不了。',
      'exa-labs 的 README 配置块带尾逗号（`"url": "...",` 紧跟 `}`），严格 `JSON.parse` 直接失败。改宽松解析后从 0 个配置变成 1 个。',
      '安全标记不能只看正文出现 “api key”——playwright-mcp 因此被误判成需要 API Key。改成优先读配置块里的 `env` 字段。',
      '分类规则里 `code|repo|git` 太泛且排序靠前，6 个样本一度全被判成 `dev-tools`。改成 topics 优先、规则从具体到泛化。',
    ],
    methodTitle: '方法',
    method: [
      '用 `raw.githubusercontent.com/{repo}/HEAD/README.md` 拉取，不消耗 GitHub API 配额。',
      '跑与生产完全相同的解析器（`scripts/radar/lib.mjs`），不是另写一份。',
      '结果写入 `data/lab.json`，本页直接读它 —— 页面上看到的就是解析器输出的原样。',
      '`tool_count` 只数 README 的 Tools 段里**最外层**列表项。playwright 数出 72、github 数出 97，而实际工具数分别约 21 与 40+ —— 部分 README 把子分类也列成条目。这个字段只作量级参考，不用于精确计费。',
    ],
    rerun: '重新生成：`node scripts/radar/lab.mjs`',
  },
  en: {
    nav: 'Benchmark',
    title: 'Benchmark: what our parser actually extracts from real MCP server READMEs',
    desc: 'We ran our own parser over 6 real MCP server READMEs and published every result, including the failures.',
    h1: 'Benchmark: real README parse rates',
    lead: 'This page is not a pitch. We ran this site’s parser over six well-known MCP server READMEs and list every result verbatim — failures included.',
    generatedFmt: (d) => `Data generated ${d}`,
    summaryTitle: 'Summary',
    summary: (s) => [
      `Fetched ${s.fetched}/${s.total}`,
      `Config block extracted ${s.withConfig}/${s.fetched}`,
      `Install command extracted ${s.withCommands}/${s.fetched}`,
      `Client tags detected ${s.withClients}/${s.fetched}`,
      `Gate 4 (parseable config) passed ${s.gate4}/${s.fetched}`,
    ],
    tableTitle: 'Per-repo results',
    cols: {
      repo: 'Repository',
      readme: 'README chars',
      configs: 'Config blocks',
      commands: 'Commands',
      clients: 'Clients',
      category: 'Category',
      tools: 'Tools',
      gate4: 'Gate 4',
    },
    yes: 'pass',
    no: 'fail',
    unknown: 'n/a',
    findingsTitle: 'What this benchmark exposed',
    findings: [
      'A module-level `g` regex for code fences does not reset `lastIndex` between calls — from the 4th repo onward every config block was silently skipped. A single-call unit test can never catch this.',
      'exa-labs writes trailing commas inside its JSON block (`"url": "...",` right before `}`). Strict `JSON.parse` fails outright. Loose parsing took it from 0 configs to 1.',
      'Security flags cannot be read from prose alone — playwright-mcp was mislabeled as needing an API key. Fixed by reading the config block’s `env` first.',
      'Category rules containing `code|repo|git` were both too broad and too early, so all six samples were once classified `dev-tools`. Now topics first, rules ordered specific → general.',
    ],
    methodTitle: 'Method',
    method: [
      'Fetched via `raw.githubusercontent.com/{repo}/HEAD/README.md` — no GitHub API quota used.',
      'Runs the exact production parser (`scripts/radar/lib.mjs`), not a reimplementation.',
      'Results land in `data/lab.json`; this page reads that file directly, so what you see is the parser output verbatim.',
      '`tool_count` counts only the **outermost** list items in a README’s Tools section. Playwright counts 72 and GitHub counts 97, while their real tool counts are roughly 21 and 40+ — some READMEs list subcategories as entries too. Treat this field as an order-of-magnitude signal, not for exact accounting.',
    ],
    rerun: 'Regenerate: `node scripts/radar/lab.mjs`',
  },
  ja: {
    nav: '実測',
    title: '実測：有名 MCP サーバーの README から実際に何が抽出できるか',
    desc: '6 つの実在する MCP サーバー README に自前パーサーを走らせ、成功も失敗もそのまま公開します。',
    h1: '実測：README 解析の実際の成功率',
    lead: 'このページは宣伝ではありません。有名な MCP サーバー 6 つの実 README に当サイトのパーサーを走らせ、結果をそのまま並べています（失敗も含めて）。',
    generatedFmt: (d) => `データ生成 ${d}`,
    summaryTitle: '集計',
    summary: (s) => [
      `取得成功 ${s.fetched}/${s.total}`,
      `設定ブロック抽出 ${s.withConfig}/${s.fetched}`,
      `インストールコマンド抽出 ${s.withCommands}/${s.fetched}`,
      `クライアント判定 ${s.withClients}/${s.fetched}`,
      `ゲート 4（解析可能な設定）通過 ${s.gate4}/${s.fetched}`,
    ],
    tableTitle: '個別結果',
    cols: {
      repo: 'リポジトリ',
      readme: 'README 文字数',
      configs: '設定ブロック',
      commands: 'コマンド',
      clients: 'クライアント',
      category: '分類',
      tools: 'ツール数',
      gate4: 'ゲート 4',
    },
    yes: '通過',
    no: '未通過',
    unknown: '未記載',
    findingsTitle: 'この実測で見つかった問題',
    findings: [
      'コードフェンス用のモジュールレベル `g` 正規表現は呼び出し間で `lastIndex` が戻らず、4 つ目のリポジトリ以降すべての設定ブロックを無言で取りこぼしました。1 回しか呼ばない単体テストでは絶対に見つかりません。',
      'exa-labs の README は JSON ブロックに末尾カンマがあり（`"url": "...",` の直後に `}`）、厳密な `JSON.parse` は失敗します。寛容な解析に変えて 0 件→1 件になりました。',
      'セキュリティ表示を本文の語句だけで判断すると playwright-mcp が「API キー必須」と誤判定されます。設定ブロックの `env` を優先して読むよう変更しました。',
      '分類ルールの `code|repo|git` が広すぎ、かつ順序が早すぎて 6 サンプルすべてが `dev-tools` になった時期があります。topics 優先・具体から汎用へ並べ替えました。',
    ],
    methodTitle: '方法',
    method: [
      '`raw.githubusercontent.com/{repo}/HEAD/README.md` から取得。GitHub API の割当は消費しません。',
      '本番と同一のパーサー（`scripts/radar/lib.mjs`）を使用。別実装ではありません。',
      '結果は `data/lab.json` に書き出し、このページはそれを直接読みます。表示はパーサー出力そのままです。',
      '`tool_count` は README の Tools 節の**最外層**リスト項目だけを数えます。playwright は 72、github は 97 と数えられますが、実際のツール数はそれぞれ約 21 と 40+ です —— 一部の README はサブカテゴリも項目として列挙するためです。この値は桁感の参考であり、厳密な計測には使えません。',
    ],
    rerun: '再生成：`node scripts/radar/lab.mjs`',
  },
  ko: {
    nav: '실측',
    title: '실측: 유명 MCP 서버 README에서 실제로 무엇을 뽑아낼 수 있나',
    desc: '실존하는 MCP 서버 6개의 README에 자체 파서를 돌려 성공과 실패를 그대로 공개합니다.',
    h1: '실측: README 파싱 실제 성공률',
    lead: '이 페이지는 홍보가 아닙니다. 유명 MCP 서버 6개의 실제 README에 이 사이트의 파서를 돌리고, 실패까지 그대로 나열했습니다.',
    generatedFmt: (d) => `데이터 생성 ${d}`,
    summaryTitle: '집계',
    summary: (s) => [
      `가져오기 성공 ${s.fetched}/${s.total}`,
      `설정 블록 추출 ${s.withConfig}/${s.fetched}`,
      `설치 명령 추출 ${s.withCommands}/${s.fetched}`,
      `클라이언트 판별 ${s.withClients}/${s.fetched}`,
      `게이트 4(파싱 가능한 설정) 통과 ${s.gate4}/${s.fetched}`,
    ],
    tableTitle: '개별 결과',
    cols: {
      repo: '저장소',
      readme: 'README 문자',
      configs: '설정 블록',
      commands: '명령',
      clients: '클라이언트',
      category: '분류',
      tools: '도구 수',
      gate4: '게이트 4',
    },
    yes: '통과',
    no: '미통과',
    unknown: '미표기',
    findingsTitle: '이 실측이 드러낸 문제',
    findings: [
      '코드 펜스용 모듈 레벨 `g` 정규식은 호출 사이에 `lastIndex`가 초기화되지 않아, 네 번째 저장소부터 모든 설정 블록을 조용히 놓쳤습니다. 한 번만 호출하는 단위 테스트로는 절대 잡히지 않습니다.',
      'exa-labs의 README는 JSON 블록에 끝 쉼표가 있어(`"url": "...",` 바로 뒤 `}`) 엄격한 `JSON.parse`가 실패합니다. 관대한 파싱으로 바꿔 0개에서 1개가 되었습니다.',
      '보안 표시를 본문 문구만으로 판단하면 playwright-mcp가 "API 키 필요"로 오판됩니다. 설정 블록의 `env`를 먼저 읽도록 바꿨습니다.',
      '분류 규칙의 `code|repo|git`이 너무 넓고 순서도 앞이라 한때 6개 샘플이 모두 `dev-tools`로 분류됐습니다. topics 우선, 구체적 규칙부터 배치하도록 수정했습니다.',
    ],
    methodTitle: '방법',
    method: [
      '`raw.githubusercontent.com/{repo}/HEAD/README.md`로 가져오며 GitHub API 할당량을 쓰지 않습니다.',
      '운영과 동일한 파서(`scripts/radar/lib.mjs`)를 사용합니다. 별도 구현이 아닙니다.',
      '결과는 `data/lab.json`에 기록되고 이 페이지가 그대로 읽습니다.',
      '`tool_count`는 README의 Tools 절에서 **가장 바깥쪽** 목록 항목만 셉니다. playwright는 72, github은 97로 세어지지만 실제 도구 수는 각각 약 21과 40+입니다 — 일부 README가 하위 분류까지 항목으로 나열하기 때문입니다. 이 값은 자릿수 참고용이며 정확한 계산에는 쓸 수 없습니다.',
    ],
    rerun: '재생성: `node scripts/radar/lab.mjs`',
  },
};
