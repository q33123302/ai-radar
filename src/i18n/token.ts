import type { Lang } from './site';

export interface TokenUI {
  nav: string;
  title: string;
  h1: string;
  lead: string;
  inputTitle: string;
  inputHint: string;
  pastePlaceholder: string;
  sample: string;
  contextLabel: string;
  results: {
    servers: string;
    tools: string;
    tokens: string;
    ratio: string;
    turns: string;
    range: string;
  };
  budget: {
    ok: string;
    warn: string;
  };
  note: string;
  turnsNote: string;
  assumption: string;
  howTitle: string;
  how: string[];
  ctaBuilder: string;
  ctaConvert: string;
  emptyHint: string;
  resultRange: string;
  parseError: string;
  detailTitle: string;
  hitLabel: string;
  missLabel: string;
}

export const TOKEN_UI: Record<Lang, TokenUI> = {
  zh: {
    nav: 'Token 计算器',
    title: 'MCP Token 计算器：粘贴配置算上下文开销',
    h1: 'MCP Token 成本计算器',
    lead: '粘贴你的 `mcpServers` 配置，算清这些 server 会**常驻占用多少上下文**——装太多会挤掉模型读文件和推理的空间。',
    inputTitle: '粘贴配置',
    inputHint: '支持 `mcpServers` / `servers` 包裹的 JSON、单个 server 对象，以及 Codex 的 `config.toml`（`[mcp_servers.x]`）。纯本地计算，不上传。',
    pastePlaceholder: '{\n  "mcpServers": {\n    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] }\n  }\n}',
    sample: '填入示例',
    contextLabel: '上下文窗口',
    results: {
      servers: '服务器',
      tools: '工具数',
      tokens: '常驻 token',
      ratio: '占上下文',
      turns: '15 轮会话累计',
      range: '区间',
    },
    budget: {
      ok: '在这个窗口下属于合理范围。',
      warn: '已超过建议上限（10%）。常驻开销过大会挤占读文件与推理的空间，建议减到 3–5 个 server。',
    },
    note: '这是**量级参考**，不是精确值：单个 tool 的 JSON Schema 从 80 到 150 token 不等，参数越复杂越占地方。',
    turnsNote: 'MCP schema 每轮对话都重新注入，15 轮下来累计消耗 = 基础 token × 15',
    assumption: '有 {n} 个 server 不在我们的数据库里，按每个 5 个工具估算。',
    howTitle: '怎么估的',
    how: [
      '**每个 tool ≈ 250 token（真机实测校准）**：MCP 工具定义包含 name、description 和完整的 JSON Schema 参数树。2026-12-06 对 context7(2)、filesystem(14)、playwright(25) 真机握手，实测密度 236–777 token/tool，中位约 250。',
      '**每个 server 另加 40 token**：握手说明、工具清单前缀等固定开销。',
      '**超过上下文 10% 就该警惕**：200K 窗口下即 20,000 token，通常意味着 30 个以上工具，模型会开始丢细节。',
    ],
    ctaBuilder: '不确定装哪几个？用组合生成器 →',
    ctaConvert: '配置格式不对？去配置互转 →',
    emptyHint: '粘贴配置，或点「填入示例」开始计算。',
    resultRange: '—',
    parseError: '解析失败：JSON 请检查括号/引号/尾逗号；Codex TOML 需含 [mcp_servers.x]',
    detailTitle: '逐项占用（按 token 降序）',
    hitLabel: '命中库',
    missLabel: '未命中，按 5 个估',
  },
  en: {
    nav: 'Token calculator',
    title: 'MCP Token Calculator: Paste Config, See Cost',
    h1: 'MCP token cost calculator',
    lead: 'Paste your `mcpServers` config and see how much context these servers **permanently occupy** — too many will crowd out file reading and reasoning.',
    inputTitle: 'Paste config',
    inputHint: 'Accepts JSON wrapped in `mcpServers` / `servers`, a single server object, or Codex `config.toml` (`[mcp_servers.x]`). Computed locally, never uploaded.',
    pastePlaceholder: '{\n  "mcpServers": {\n    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] }\n  }\n}',
    sample: 'Load sample',
    contextLabel: 'Context window',
    results: {
      servers: 'Servers',
      tools: 'Tools',
      tokens: 'Resident tokens',
      ratio: 'Of context',
      turns: '15-turn session total',
      range: 'Range',
    },
    budget: {
      ok: 'Reasonable for this window.',
      warn: 'Above the 10% guideline. Heavy resident cost crowds out file reading and reasoning — trim to 3–5 servers.',
    },
    note: 'This is an **order of magnitude**, not an exact figure: a single tool’s JSON Schema ranges from 80 to 150 tokens depending on parameter complexity.',
    turnsNote: 'MCP schemas are re-injected every turn — 15 turns = base tokens × 15',
    assumption: '{n} server(s) are not in our database; assumed 5 tools each.',
    howTitle: 'How it is estimated',
    how: [
      '**~250 tokens per tool (calibrated by real probes)**: an MCP tool definition carries name, description and the full JSON Schema parameter tree. Probed context7(2), filesystem(14), playwright(25) on 2026-12-06 — measured 236–777 tokens/tool, median ~250.',
      '**+40 tokens per server** for handshake notes and tool-list prefixes.',
      '**Above 10% of context is a red flag**: 20,000 tokens at 200K, usually 30+ tools, and the model starts dropping details.',
    ],
    ctaBuilder: 'Not sure which to install? Use the builder →',
    ctaConvert: 'Wrong format? Convert your config →',
    emptyHint: 'Paste a config, or click “Load sample” to start.',
    resultRange: '—',
    parseError: 'Parse failed — JSON: check brackets/quotes/trailing commas; Codex TOML must contain [mcp_servers.x]',
    detailTitle: 'Per-server cost (highest first)',
    hitLabel: 'matched',
    missLabel: 'not in DB, assumed 5',
  },
  ja: {
    nav: 'トークン計算',
    title: 'MCP トークン計算：設定を貼って計測',
    h1: 'MCP トークンコスト計算機',
    lead: '`mcpServers` 設定を貼ると、これらの server が**常駐でどれだけコンテキストを占有するか**が分かります。入れすぎるとファイル読み込みや推論の余地が削られます。',
    inputTitle: '設定を貼り付け',
    inputHint: '`mcpServers` / `servers` で包んだ JSON、単一 server オブジェクト、Codex の `config.toml`（`[mcp_servers.x]`）を受け付けます。ローカル計算のみ、送信しません。',
    pastePlaceholder: '{\n  "mcpServers": {\n    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] }\n  }\n}',
    sample: 'サンプルを入れる',
    contextLabel: 'コンテキスト窓',
    results: {
      servers: 'サーバー',
      tools: 'ツール数',
      tokens: '常駐トークン',
      ratio: '占有率',
      turns: '15 ターン累計',
      range: '範囲',
    },
    budget: {
      ok: 'この窓では妥当な範囲です。',
      warn: '推奨上限（10%）を超えています。常駐コストが大きいとファイル読み込みと推論の余地が削られます。3〜5 個に絞ってください。',
    },
    note: '**桁感の参考値**であり正確値ではありません。1 ツールの JSON Schema は 80〜150 トークンで、引数が複雑なほど増えます。',
    turnsNote: 'MCP schema は毎ターン再注入されるため、15 ターンで基礎トークン × 15',
    assumption: '{n} 個のサーバーはデータベースに無いため、各 5 ツールとして概算しています。',
    howTitle: '算出方法',
    how: [
      '**1 ツール ≈ 110 トークン**：name・description・JSON Schema の引数ツリーが丸ごとシステムプロンプトに入ります。',
      '**1 サーバーあたり +40 トークン**：ハンドシェイク説明やツール一覧の前置きなど。',
      '**コンテキストの 10% 超は危険信号**：200K なら 20,000 トークン、概ね 30 ツール以上でモデルは細部を落とし始めます。',
    ],
    ctaBuilder: 'どれを入れるか迷う？組み合わせ生成器へ →',
    ctaConvert: '形式が違う？設定変換へ →',
    emptyHint: '設定を貼るか「サンプルを入れる」を押してください。',
    resultRange: '—',
    parseError: '解析に失敗しました。JSON は括弧・引用符・末尾カンマ、Codex TOML は [mcp_servers.x] を確認してください',
    detailTitle: 'サーバー別コスト（トークン降順）',
    hitLabel: 'DB 一致',
    missLabel: '未登録・5 個と仮定',
  },
  ko: {
    nav: '토큰 계산기',
    title: 'MCP 토큰 계산기: 설정 붙여넣기 측정',
    h1: 'MCP 토큰 비용 계산기',
    lead: '`mcpServers` 설정을 붙여넣으면 이 server들이 **상주로 얼마나 컨텍스트를 차지하는지** 계산합니다. 너무 많이 넣으면 파일 읽기와 추론 공간이 줄어듭니다.',
    inputTitle: '설정 붙여넣기',
    inputHint: '`mcpServers` / `servers`로 감싼 JSON, 단일 server 객체, Codex `config.toml`(`[mcp_servers.x]`)을 받습니다. 로컬 계산만 하며 전송하지 않습니다.',
    pastePlaceholder: '{\n  "mcpServers": {\n    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem"] }\n  }\n}',
    sample: '예시 채우기',
    contextLabel: '컨텍스트 창',
    results: {
      servers: '서버',
      tools: '도구 수',
      tokens: '상주 토큰',
      ratio: '점유율',
      turns: '15턴 누적',
      range: '범위',
    },
    budget: {
      ok: '이 창에서는 적정 범위입니다.',
      warn: '권장 상한(10%)을 넘었습니다. 상주 비용이 크면 파일 읽기와 추론 공간이 줄어듭니다. 3–5개로 줄이세요.',
    },
    note: '**규모 참고치**이며 정확한 값이 아닙니다. 도구 하나의 JSON Schema는 80–150 토큰이고, 인자가 복잡할수록 커집니다.',
    turnsNote: 'MCP schema 는 매 턴 재주입되므로 15턴 = 기본 토큰 × 15',
    assumption: '{n}개 서버는 데이터베이스에 없어 각 5개 도구로 추정했습니다.',
    howTitle: '계산 방식',
    how: [
      '**도구당 ≈ 110 토큰**: name, description, 전체 JSON Schema 인자 트리가 시스템 프롬프트에 그대로 들어갑니다.',
      '**서버당 +40 토큰**: 핸드셰이크 설명과 도구 목록 접두부 등 고정 비용.',
      '**컨텍스트 10% 초과는 경고 신호**: 200K에서 20,000 토큰, 대략 도구 30개 이상이면 모델이 세부를 놓치기 시작합니다.',
    ],
    ctaBuilder: '무엇을 넣을지 모르겠다면? 조합 생성기 →',
    ctaConvert: '형식이 다르다면? 설정 변환 →',
    emptyHint: '설정을 붙여넣거나 “예시 채우기”를 누르세요.',
    resultRange: '—',
    parseError: '파싱 실패 — JSON은 괄호/따옴표/끝 쉼표, Codex TOML은 [mcp_servers.x] 포함 여부를 확인하세요',
    detailTitle: '서버별 비용 (토큰 내림차순)',
    hitLabel: 'DB 일치',
    missLabel: '미등록, 5개로 추정',
  },
};
