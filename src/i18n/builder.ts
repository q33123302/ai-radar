/** 组合生成器四语文案。 */
import type { Lang } from './site';

export const BUILDER_UI: Record<
  Lang,
  {
    nav: string;
    title: string;
    desc: string;
    h1: string;
    lead: string;
    clientLabel: string;
    scenarioLabel: string;
    /** 占位符模板：{n} / {total} / {perTool}。浏览器端直接替换，避免用函数输出反推模板。 */
    resultTitleTpl: string;
    tokenLineTpl: string;
    clients: Record<string, string>;
    scenarios: Record<string, string>;
    resultTitle: (n: number) => string;
    tokenLine: (total: number, perTool: number) => string;
    tokenCaveat: string;
    tokenUnknown: (n: number) => string;
    configTitle: string;
    copy: string;
    copied: string;
    missing: (names: string) => string;
    dedupeNote: string;
    empty: string;
    whyTitle: string;
    whyParas: string[];
    toolsFmt: (n: number) => string;
    noToolCount: string;
    viewDetail: string;
  }
> = {
  zh: {
    nav: '组合生成器',
    title: 'MCP 精简组合生成器 — 选出不冲突的 3–5 个，看清吃掉多少上下文',
    desc: '按客户端与场景推荐不冲突的轻量 MCP 组合，估算常驻上下文 Token，一键生成可粘贴的配置。',
    h1: 'MCP 精简组合生成器',
    lead: '装太多 MCP 会让助手变笨 —— 工具定义全部常驻 system prompt，同类 server 还会互相抢活。这里帮你选出 3–5 个不冲突的，并看清大约会吃掉多少上下文。',
    clientLabel: '你的客户端',
    scenarioLabel: '你要做的事',
    resultTitleTpl: '推荐 {n} 个',
    tokenLineTpl: '常驻上下文约 {total} token（{tools} 个 tool × {perTool}(实测校准) + {servers} 个 server × {serverOverhead}）',
    clients: {
      'claude-code': 'Claude Code',
      cursor: 'Cursor',
      codex: 'Codex',
      vscode: 'VS Code',
    },
    scenarios: {
      frontend: '前端开发',
      docs: '写文档 / 查资料',
      database: '查数据库',
      research: '做研究 / 搜网页',
      browser: '跑浏览器自动化',
    },
    resultTitle: (n) => `推荐 ${n} 个`,
    tokenLine: (total, perTool) => `常驻上下文约 ${total.toLocaleString()} token（按每个 tool ${perTool} token 估算）`,
    tokenCaveat: '这是**量级参考**，不是精确值。误差可能达数倍：tool 数来自 README 的 Tools 段，部分项目会把子分类或参数也列成条目（playwright 实际约 21 个 tool，README 段落能数出 72）。真实 token 请在客户端的 usage 面板确认。',
    tokenUnknown: (n) => `有 ${n} 个项目的 tool 数未标注，未计入估算。`,
    configTitle: '合并后的配置（可直接粘贴）',
    copy: '复制',
    copied: '已复制',
    missing: (names) => `以下项目没有可解析的配置块，需手动查 README：${names}`,
    dedupeNote: '同一分类只保留评分最高的一个 —— 两个 filesystem 或两个 browser server 会互相抢工具，反而降低准确率。',
    empty: '当前条件下没有可推荐的项目。',
    whyTitle: '为什么不是「全装上」',
    whyParas: [
      'MCP 的 tool 定义会整段进入 system prompt。装 10 个 server、40 个 tool，就是几千到上万 token 的常驻开销 —— 它挤掉的是你真正想让它读的代码和文档。',
      '比 token 更麻烦的是**同类冲突**：两个 filesystem server 各有一套 read/write，助手选错工具的概率显著上升。所以这里按分类去重，只留一个。',
    ],
    toolsFmt: (n) => `${n} 个 tool`,
    noToolCount: 'tool 数未标注',
    viewDetail: '详情',
  },
  en: {
    nav: 'Stack builder',
    title: 'Lean MCP stack builder — pick 3–5 that do not conflict, see the context cost',
    desc: 'Recommend a non-conflicting lean MCP set for your client and scenario, estimate resident context tokens, and generate a paste-ready config.',
    h1: 'Lean MCP stack builder',
    lead: 'Too many MCP servers make assistants worse: every tool definition sits in the system prompt, and same-category servers compete for the same calls. Pick 3–5 that do not overlap, and see roughly what they cost.',
    clientLabel: 'Your client',
    scenarioLabel: 'What you are doing',
    resultTitleTpl: '{n} recommended',
    tokenLineTpl: '~{total} tokens resident ({tools} tools × {perTool} (probed) + {servers} servers × {serverOverhead})',
    clients: {
      'claude-code': 'Claude Code',
      cursor: 'Cursor',
      codex: 'Codex',
      vscode: 'VS Code',
    },
    scenarios: {
      frontend: 'Front-end work',
      docs: 'Writing docs / research',
      database: 'Querying databases',
      research: 'Research / web search',
      browser: 'Browser automation',
    },
    resultTitle: (n) => `${n} recommended`,
    tokenLine: (total, perTool) => `~${total.toLocaleString()} tokens resident (estimated at ${perTool} tokens per tool)`,
    tokenCaveat: 'This is an **order-of-magnitude reference**, not a precise number. Error can be several-fold: tool counts come from the README “Tools” section, and some projects list subcategories or parameters as entries too (playwright actually has ~21 tools, its README section counts 72). Check your client usage panel for the real figure.',
    tokenUnknown: (n) => `${n} project(s) have no tool count and are excluded from the estimate.`,
    configTitle: 'Merged config (paste-ready)',
    copy: 'Copy',
    copied: 'Copied',
    missing: (names) => `No parseable config block for: ${names} — check their READMEs manually.`,
    dedupeNote: 'One server per category only — two filesystem or two browser servers fight over the same tools and hurt accuracy.',
    empty: 'No projects match these filters.',
    whyTitle: 'Why not "install everything"',
    whyParas: [
      'MCP tool definitions go into the system prompt wholesale. Ten servers and forty tools means thousands to tens of thousands of resident tokens — crowding out the code and docs you actually want it to read.',
      'Worse than the token cost is **category collision**: two filesystem servers each expose read/write, and the assistant increasingly picks the wrong one. That is why this dedupes by category.',
    ],
    toolsFmt: (n) => `${n} tools`,
    noToolCount: 'tool count unknown',
    viewDetail: 'Details',
  },
  ja: {
    nav: '構成ビルダー',
    title: 'MCP 最小構成ビルダー — 競合しない 3〜5 個を選び、コンテキスト消費を見る',
    desc: 'クライアントと用途から競合しない軽量 MCP 構成を提案し、常駐コンテキストのトークン数を見積もり、貼るだけの設定を生成します。',
    h1: 'MCP 最小構成ビルダー',
    lead: 'MCP を入れすぎるとアシスタントは賢くならず、むしろ鈍くなります。ツール定義はすべて system prompt に常駐し、同分類のサーバー同士が同じ呼び出しを奪い合うからです。競合しない 3〜5 個を選び、およそのコストを示します。',
    clientLabel: 'お使いのクライアント',
    scenarioLabel: 'やりたいこと',
    resultTitleTpl: '{n} 個を推奨',
    tokenLineTpl: '常駐コンテキスト約 {total} トークン（{tools} ツール × {perTool}(実測校正) ＋ {servers} サーバー × {serverOverhead}）',
    clients: {
      'claude-code': 'Claude Code',
      cursor: 'Cursor',
      codex: 'Codex',
      vscode: 'VS Code',
    },
    scenarios: {
      frontend: 'フロントエンド開発',
      docs: 'ドキュメント作成・調査',
      database: 'データベース検索',
      research: 'リサーチ・Web 検索',
      browser: 'ブラウザ自動化',
    },
    resultTitle: (n) => `${n} 個を推奨`,
    tokenLine: (total, perTool) => `常駐コンテキスト約 ${total.toLocaleString()} トークン（1 ツール ${perTool} トークンで概算）`,
    tokenCaveat: 'これは**桁感の参考値**であり精密値ではありません。誤差は数倍に達することがあります：ツール数は README の Tools 節から数えており、一部のプロジェクトはサブカテゴリやパラメータも項目として列挙します（playwright の実ツールは約 21 個ですが、README 節からは 72 個数えられます）。実際の値はクライアントの usage で確認してください。',
    tokenUnknown: (n) => `${n} 件はツール数が未記載のため概算に含まれていません。`,
    configTitle: '結合した設定（貼り付け可）',
    copy: 'コピー',
    copied: 'コピーしました',
    missing: (names) => `解析可能な設定ブロックがない項目：${names}（README を直接確認してください）`,
    dedupeNote: '同一カテゴリは 1 つだけ残します。filesystem や browser のサーバーが 2 つあるとツールを取り合い、精度が落ちます。',
    empty: 'この条件に合うプロジェクトはありません。',
    whyTitle: '「全部入れる」が良くない理由',
    whyParas: [
      'MCP のツール定義は丸ごと system prompt に入ります。10 サーバー・40 ツールなら数千〜数万トークンが常駐し、本当に読ませたいコードや文書を押し出します。',
      'トークンより厄介なのが**同分類の衝突**です。filesystem サーバーが 2 つあると read/write が二重になり、アシスタントが誤ったツールを選ぶ確率が上がります。だからここでは分類ごとに 1 つに絞ります。',
    ],
    toolsFmt: (n) => `${n} ツール`,
    noToolCount: 'ツール数未記載',
    viewDetail: '詳細',
  },
  ko: {
    nav: '구성 빌더',
    title: 'MCP 최소 구성 빌더 — 충돌 없는 3~5개를 고르고 컨텍스트 비용 확인',
    desc: '클라이언트와 용도에 맞춰 충돌하지 않는 경량 MCP 구성을 추천하고, 상주 컨텍스트 토큰을 추정해 붙여넣기용 설정을 생성합니다.',
    h1: 'MCP 최소 구성 빌더',
    lead: 'MCP를 너무 많이 설치하면 어시스턴트가 좋아지기는커녕 둔해집니다. 도구 정의가 전부 system prompt에 상주하고, 같은 분류의 서버끼리 같은 호출을 두고 경쟁하기 때문입니다. 충돌 없는 3~5개를 골라 대략적인 비용을 보여드립니다.',
    clientLabel: '사용하는 클라이언트',
    scenarioLabel: '하려는 작업',
    resultTitleTpl: '{n}개 추천',
    tokenLineTpl: '상주 컨텍스트 약 {total} 토큰 ({tools}개 도구 × {perTool}(실측 보정) + {servers}개 서버 × {serverOverhead})',
    clients: {
      'claude-code': 'Claude Code',
      cursor: 'Cursor',
      codex: 'Codex',
      vscode: 'VS Code',
    },
    scenarios: {
      frontend: '프론트엔드 개발',
      docs: '문서 작성 / 자료 조사',
      database: '데이터베이스 조회',
      research: '리서치 / 웹 검색',
      browser: '브라우저 자동화',
    },
    resultTitle: (n) => `${n}개 추천`,
    tokenLine: (total, perTool) => `상주 컨텍스트 약 ${total.toLocaleString()} 토큰 (도구당 ${perTool} 토큰 기준 추정)`,
    tokenCaveat: '**자릿수 참고값**이며 정밀한 수치가 아닙니다. 오차가 몇 배에 달할 수 있습니다: 도구 수는 README의 Tools 절에서 세는데, 일부 프로젝트는 하위 분류나 파라미터까지 항목으로 나열합니다(playwright 실제 도구는 약 21개지만 README 절에서는 72개로 세어집니다). 실제 값은 클라이언트 usage에서 확인하세요.',
    tokenUnknown: (n) => `${n}개는 도구 수가 표기되지 않아 추정에서 제외했습니다.`,
    configTitle: '병합된 설정 (바로 붙여넣기)',
    copy: '복사',
    copied: '복사됨',
    missing: (names) => `파싱 가능한 설정 블록이 없는 항목: ${names} (README를 직접 확인하세요)`,
    dedupeNote: '같은 분류는 점수가 가장 높은 하나만 남깁니다. filesystem이나 browser 서버가 두 개면 도구를 두고 경쟁해 정확도가 떨어집니다.',
    empty: '이 조건에 맞는 프로젝트가 없습니다.',
    whyTitle: '"전부 설치"가 안 좋은 이유',
    whyParas: [
      'MCP 도구 정의는 system prompt에 통째로 들어갑니다. 서버 10개, 도구 40개면 수천에서 수만 토큰이 상주하며, 정작 읽어야 할 코드와 문서를 밀어냅니다.',
      '토큰보다 곤란한 것은 **같은 분류의 충돌**입니다. filesystem 서버가 둘이면 read/write가 중복되어 어시스턴트가 잘못된 도구를 고를 확률이 올라갑니다. 그래서 분류당 하나로 줄입니다.',
    ],
    toolsFmt: (n) => `도구 ${n}개`,
    noToolCount: '도구 수 미표기',
    viewDetail: '상세',
  },
};
