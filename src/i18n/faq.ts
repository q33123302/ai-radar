/**
 * FAQ 内容（四语）。
 *
 * 设计原则：**前 40 字直接给答案** —— AI Mode / 精选摘要抓的就是开头那句。
 * 每条都是一个真实搜索问句，不是「什么是 MCP」这种泛问题。
 */

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQ: Record<string, Record<'zh' | 'en' | 'ja' | 'ko', FaqItem[]>> = {
  /** /for/* 客户端落地页 */
  forClient: {
    zh: [
      {
        q: 'MCP 配置文件放在哪里？',
        a: 'Claude Desktop 在 ~/Library/Application Support/Claude/claude_desktop_config.json（macOS）或 %APPDATA%\\Claude\\（Windows）；Cursor 在 ~/.cursor/mcp.json（全局）或 .cursor/mcp.json（项目级）；VS Code 在 .vscode/mcp.json。改完都要重启客户端才生效。',
      },
      {
        q: '为什么我粘贴的配置不生效？',
        a: '最常见三个原因：一是键名不对——VS Code 用 servers 不是 mcpServers；二是 JSON 尾逗号或注释导致解析失败；三是没重启客户端。另外路径里有空格的话，command 要用绝对路径并确保引号正确。',
      },
      {
        q: '装几个 MCP Server 比较合适？',
        a: '实测数据建议 3–5 个高频的就够。因为所有 tools/list 的 JSON Schema 都会全量注入 system prompt：单个 sentry-mcp 就要 70,251 token，占 200K 窗口的 35%；而 brave-search + puppeteer + slack + context7 四个加起来才 2,767 token。装多了不是更强，是更慢。',
      },
      {
        q: '怎么判断一个 MCP Server 值不值得装？',
        a: '先看它的真实工具数和常驻 token，不要只看 README——实测发现 server-filesystem 自述 7 个工具实际返回 14 个，firecrawl-mcp 自述 31 个实际 28 个。工具数还会骗人：sequential-thinking 只有一个工具却要 1,003 token，github-mcp-server 26 个工具每个只要 136 token。',
      },
    ],
    en: [
      {
        q: 'Where does the MCP config file go?',
        a: 'Claude Desktop: ~/Library/Application Support/Claude/claude_desktop_config.json (macOS) or %APPDATA%\\Claude\\ (Windows). Cursor: ~/.cursor/mcp.json (global) or .cursor/mcp.json (project). VS Code: .vscode/mcp.json. Restart the client after editing.',
      },
      {
        q: 'Why is my pasted config not working?',
        a: 'Three usual causes: the key name is wrong (VS Code uses servers, not mcpServers), trailing commas or comments break JSON parsing, or the client was not restarted. If a path contains spaces, use the absolute path with correct quoting.',
      },
      {
        q: 'How many MCP servers should I install?',
        a: 'Measured data says 3–5 high-frequency ones. Every tools/list JSON Schema is injected into the system prompt in full: sentry-mcp alone costs 70,251 tokens (35% of a 200K window), while brave-search + puppeteer + slack + context7 together cost 2,767. More servers is not more capable — it is slower.',
      },
      {
        q: 'How do I tell whether an MCP server is worth installing?',
        a: 'Check its real tool count and resident token cost, not just the README — server-filesystem claims 7 tools and returns 14; firecrawl-mcp claims 31 and returns 28. Tool count also misleads: sequential-thinking has one tool costing 1,003 tokens, while github-mcp-server has 26 at 136 each.',
      },
    ],
    ja: [
      {
        q: 'MCP の設定ファイルはどこに置きますか？',
        a: 'Claude Desktop は ~/Library/Application Support/Claude/claude_desktop_config.json（macOS）または %APPDATA%\\Claude\\（Windows）。Cursor は ~/.cursor/mcp.json（グローバル）または .cursor/mcp.json（プロジェクト）。VS Code は .vscode/mcp.json。編集後はクライアントの再起動が必要です。',
      },
      {
        q: '貼り付けた設定が反映されないのはなぜですか？',
        a: 'よくある原因は三つ：キー名の誤り（VS Code は mcpServers ではなく servers）、末尾カンマやコメントによる JSON 解析失敗、クライアント未再起動。パスに空白がある場合は絶対パスと正しい引用符を使ってください。',
      },
      {
        q: 'MCP Server はいくつ入れるのが適切ですか？',
        a: '実測では 3〜5 個の高頻度なもので十分です。tools/list の JSON Schema はすべて system prompt に全量注入されるため、sentry-mcp 単体で 70,251 トークン（200K の 35%）を消費します。一方 brave-search + puppeteer + slack + context7 の 4 つで合計 2,767 トークンです。',
      },
      {
        q: 'MCP Server を入れる価値があるかはどう判断しますか？',
        a: 'README ではなく実際のツール数と常駐トークンを見てください。server-filesystem は 7 個と自称して 14 個返し、firecrawl-mcp は 31 個と自称して 28 個でした。ツール数も当てになりません：sequential-thinking は 1 個で 1,003 トークン、github-mcp-server は 26 個で各 136 トークンです。',
      },
    ],
    ko: [
      {
        q: 'MCP 설정 파일은 어디에 두나요?',
        a: 'Claude Desktop 은 ~/Library/Application Support/Claude/claude_desktop_config.json (macOS) 또는 %APPDATA%\\Claude\\ (Windows). Cursor 는 ~/.cursor/mcp.json (전역) 또는 .cursor/mcp.json (프로젝트). VS Code 는 .vscode/mcp.json. 수정 후 클라이언트를 재시작해야 합니다.',
      },
      {
        q: '붙여넣은 설정이 적용되지 않는 이유는?',
        a: '흔한 원인 세 가지: 키 이름 오류(VS Code 는 mcpServers 가 아니라 servers), 끝 쉼표나 주석으로 인한 JSON 파싱 실패, 클라이언트 미재시작. 경로에 공백이 있으면 절대 경로와 올바른 따옴표를 사용하세요.',
      },
      {
        q: 'MCP Server 는 몇 개 설치하는 게 적당한가요?',
        a: '실측 기준 3~5개의 고빈도 서버면 충분합니다. tools/list 의 JSON Schema 가 모두 system prompt 에 전량 주입되기 때문에 sentry-mcp 하나가 70,251 토큰(200K 의 35%)을 차지합니다. 반면 brave-search + puppeteer + slack + context7 네 개를 합쳐도 2,767 토큰입니다.',
      },
      {
        q: 'MCP Server 의 설치 가치를 어떻게 판단하나요?',
        a: 'README 가 아니라 실제 도구 수와 상주 토큰을 보세요. server-filesystem 은 7개라고 표기하고 14개를 반환했고, firecrawl-mcp 는 31개라 표기하고 28개를 반환했습니다. 도구 수 자체도 오해를 부릅니다: sequential-thinking 은 1개에 1,003 토큰, github-mcp-server 는 26개에 각 136 토큰입니다.',
      },
    ],
  },

  /** /token/ 计算器 */
  token: {
    zh: [
      {
        q: '一个 MCP Server 会占用多少上下文？',
        a: '实测跨度极大：最轻的 puppeteer 7 个工具只占 540 token，最重的 getsentry/sentry-mcp 79 个工具占 70,251 token。中位数在 2,000–5,000 token 之间。同一个「装几个」的问题，答案能差 40 倍。',
      },
      {
        q: '为什么工具数不能用来估算 token？',
        a: '因为成本在 JSON Schema 的复杂度里，不在工具数量里。实测单工具成本跨度 13.9 倍：puppeteer 每个 77 token，apify 每个 1,076 token。sequential-thinking 只有一个工具却要 1,003 token——它的参数树很深（思考序号、分支、修订）。',
      },
      {
        q: '这些 token 数字是怎么算出来的？',
        a: '起进程、发 MCP 协议握手（initialize → notifications/initialized → tools/list），把返回的原始 JSON 交给 js-tiktoken 的 o200k_base 编码器做 BPE 精确计数。不是按字节数估算——早期版本用 bytes ÷ 3.6，实测高估了 21–29%，已弃用。',
      },
      {
        q: '200K 上下文窗口装几个 MCP 就满了？',
        a: '取决于装哪几个。重型组合 sentry + firecrawl + mongodb 三个就是 111,643 token，占 200K 的 55.8%——对话还没开始就过半。轻量组合 brave-search + puppeteer + slack + context7 四个才 2,767 token，占 1.4%。',
      },
    ],
    en: [
      {
        q: 'How much context does one MCP server use?',
        a: 'The measured spread is enormous: puppeteer with 7 tools costs 540 tokens, while getsentry/sentry-mcp with 79 tools costs 70,251. The median sits between 2,000 and 5,000 tokens. The same question — "how many should I install" — can differ by 40x.',
      },
      {
        q: 'Why can I not estimate tokens from tool count?',
        a: 'Because the cost lives in JSON Schema complexity, not in the number of tools. Measured per-tool cost spans 13.9x: puppeteer costs 77 tokens per tool, apify costs 1,076. sequential-thinking has exactly one tool and costs 1,003 tokens — its argument schema is a deep tree.',
      },
      {
        q: 'How were these token numbers produced?',
        a: 'Spawn the process, run the MCP handshake (initialize → notifications/initialized → tools/list), and feed the raw JSON to js-tiktoken with the o200k_base encoder for an exact BPE count. Not estimated from byte size — an earlier version used bytes ÷ 3.6 and over-reported by 21–29%, so it was dropped.',
      },
      {
        q: 'How many MCP servers fill a 200K context window?',
        a: 'It depends which ones. The heavy set — sentry + firecrawl + mongodb — is 111,643 tokens, 55.8% of 200K, before the conversation starts. The light set — brave-search + puppeteer + slack + context7 — is 2,767 tokens, or 1.4%.',
      },
    ],
    ja: [
      {
        q: 'MCP Server 一つでコンテキストをどれだけ使いますか？',
        a: '実測の幅は非常に大きく、puppeteer（7 ツール）は 540 トークン、getsentry/sentry-mcp（79 ツール）は 70,251 トークンです。中央値は 2,000〜5,000 トークン。「いくつ入れるか」という同じ問いでも答えが 40 倍変わります。',
      },
      {
        q: 'なぜツール数からトークンを見積もれないのですか？',
        a: 'コストは JSON Schema の複雑さにあり、ツール数にはないからです。実測のツール当たりコストは 13.9 倍の幅があります：puppeteer は 77 トークン、apify は 1,076 トークン。sequential-thinking は 1 ツールのみで 1,003 トークン——引数のツリーが深いためです。',
      },
      {
        q: 'このトークン数はどうやって算出しましたか？',
        a: 'プロセスを起動し MCP ハンドシェイク（initialize → notifications/initialized → tools/list）を実行し、返却された生 JSON を js-tiktoken の o200k_base エンコーダで BPE 精密計測しています。バイト数からの概算ではありません——初期版は bytes ÷ 3.6 を使い 21〜29% 過大評価だったため廃止しました。',
      },
      {
        q: '200K のコンテキストは MCP いくつで埋まりますか？',
        a: 'どれを入れるか次第です。重量級の sentry + firecrawl + mongodb は 111,643 トークンで 200K の 55.8%——会話開始前に半分を超えます。軽量級の brave-search + puppeteer + slack + context7 は 2,767 トークンで 1.4% です。',
      },
    ],
    ko: [
      {
        q: 'MCP Server 하나가 컨텍스트를 얼마나 쓰나요?',
        a: '실측 편차가 매우 큽니다. puppeteer(7개 도구)는 540 토큰, getsentry/sentry-mcp(79개 도구)는 70,251 토큰입니다. 중앙값은 2,000~5,000 토큰입니다. "몇 개 설치할까"라는 같은 질문의 답이 40배 차이 납니다.',
      },
      {
        q: '왜 도구 수로 토큰을 추정할 수 없나요?',
        a: '비용이 JSON Schema 복잡도에 있고 도구 개수에는 없기 때문입니다. 실측 도구당 비용 편차는 13.9배입니다: puppeteer 는 77 토큰, apify 는 1,076 토큰. sequential-thinking 은 도구가 하나뿐인데 1,003 토큰입니다 — 인자 트리가 깊기 때문입니다.',
      },
      {
        q: '이 토큰 수치는 어떻게 계산했나요?',
        a: '프로세스를 띄우고 MCP 핸드셰이크(initialize → notifications/initialized → tools/list)를 수행한 뒤, 반환된 원본 JSON 을 js-tiktoken 의 o200k_base 인코더로 BPE 정밀 계산했습니다. 바이트 추정이 아닙니다 — 초기 버전은 bytes ÷ 3.6 을 썼고 21~29% 과대평가로 판명되어 폐기했습니다.',
      },
      {
        q: '200K 컨텍스트는 MCP 몇 개로 차나요?',
        a: '무엇을 넣느냐에 달렸습니다. 중량급 sentry + firecrawl + mongodb 는 111,643 토큰으로 200K 의 55.8%입니다 — 대화 시작 전에 절반을 넘습니다. 경량급 brave-search + puppeteer + slack + context7 는 2,767 토큰으로 1.4%입니다.',
      },
    ],
  },
};

/** 把 FAQ 数组转成 schema.org FAQPage 的 JSON-LD */
export function faqJsonLd(items: FaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({
      '@type': 'Question',
      name: it.q,
      acceptedAnswer: { '@type': 'Answer', text: it.a },
    })),
  };
}

/** /convert/ 配置互转 */
export const FAQ_CONVERT: Record<'zh' | 'en' | 'ja' | 'ko', FaqItem[]> = {
  zh: [
    {
      q: 'VS Code 的 MCP 配置格式和其他客户端有什么不同？',
      a: 'VS Code 用 servers 而不是 mcpServers——这是最常见的粘贴失败原因。Claude Desktop、Cursor、Windsurf、Cline 都用 mcpServers，只有 VS Code 是 servers。配置文件名也不同：VS Code 是 .vscode/mcp.json 或 settings.json 里的 mcp 段。',
    },
    {
      q: 'Codex 用什么格式配置 MCP？',
      a: 'Codex 用 TOML 而不是 JSON，文件在 ~/.codex/config.toml，段名是 [mcp_servers.<name>]。它有 command、args、env 三个键，没有 mcpServers 这种顶层包裹。直接把 JSON 粘进 Codex 一定报错。',
    },
    {
      q: '配置互转会不会把内容上传到服务器？',
      a: '不会。整个转换在浏览器本地用 JavaScript 完成，没有任何网络请求。你可以断网后使用，功能完全一样。',
    },
    {
      q: '转换后还需要手动改什么？',
      a: '三件事要检查：一是路径里的 ~ 需要展开成绝对路径（部分客户端不认波浪号）；二是相对路径要改成相对于配置文件的位置；三是带 API Key 的环境变量值要自己补，转换器只搬结构不搬密钥。',
    },
  ],
  en: [
    {
      q: 'How is the VS Code MCP config different from other clients?',
      a: 'VS Code uses servers, not mcpServers — this is the most common reason a pasted config fails. Claude Desktop, Cursor, Windsurf and Cline all use mcpServers; only VS Code uses servers. The file location differs too: .vscode/mcp.json, or the mcp section inside settings.json.',
    },
    {
      q: 'What format does Codex use for MCP config?',
      a: 'Codex uses TOML, not JSON, in ~/.codex/config.toml with sections named [mcp_servers.<name>]. It has command, args and env keys — no top-level mcpServers wrapper. Pasting JSON into Codex always fails.',
    },
    {
      q: 'Does the converter upload my config to a server?',
      a: 'No. Everything runs locally in the browser as JavaScript with zero network requests. You can disconnect the network and it still works identically.',
    },
    {
      q: 'What still needs manual editing after conversion?',
      a: 'Three things: expand ~ to an absolute path (some clients do not resolve the tilde), make relative paths relative to the config file location, and fill in API key values yourself — the converter moves structure, not secrets.',
    },
  ],
  ja: [
    {
      q: 'VS Code の MCP 設定は他と何が違いますか？',
      a: 'VS Code は mcpServers ではなく servers を使います——これが貼り付け失敗の最多原因です。Claude Desktop、Cursor、Windsurf、Cline はすべて mcpServers で、VS Code だけが servers です。ファイル位置も .vscode/mcp.json または settings.json 内の mcp セクションと異なります。',
    },
    {
      q: 'Codex は MCP 設定にどの形式を使いますか？',
      a: 'Codex は JSON ではなく TOML を使い、~/.codex/config.toml の [mcp_servers.<name>] セクションに書きます。command、args、env の三つのキーがあり、トップレベルの mcpServers ラッパーはありません。JSON をそのまま貼ると必ず失敗します。',
    },
    {
      q: '変換時に設定がサーバーへ送信されますか？',
      a: 'いいえ。すべてブラウザ内の JavaScript で完結し、ネットワーク通信は一切ありません。オフラインでも同じように動作します。',
    },
    {
      q: '変換後に手で直す必要がある箇所は？',
      a: '三つあります。~ を絶対パスに展開する（一部クライアントはチルダを解釈しません）、相対パスを設定ファイルの位置基準に直す、API キーの値は自分で入れる——変換器は構造だけを移し、秘密情報は移しません。',
    },
  ],
  ko: [
    {
      q: 'VS Code 의 MCP 설정은 다른 클라이언트와 무엇이 다른가요?',
      a: 'VS Code 는 mcpServers 가 아니라 servers 를 씁니다 — 붙여넣기 실패의 가장 흔한 원인입니다. Claude Desktop, Cursor, Windsurf, Cline 은 모두 mcpServers 를 쓰고 VS Code 만 servers 입니다. 파일 위치도 달라서 .vscode/mcp.json 또는 settings.json 안의 mcp 섹션입니다.',
    },
    {
      q: 'Codex 는 MCP 설정에 어떤 형식을 쓰나요?',
      a: 'Codex 는 JSON 이 아니라 TOML 을 쓰며 ~/.codex/config.toml 의 [mcp_servers.<name>] 섹션에 작성합니다. command, args, env 세 개의 키가 있고 최상위 mcpServers 래퍼는 없습니다. JSON 을 그대로 붙이면 반드시 실패합니다.',
    },
    {
      q: '변환할 때 설정이 서버로 업로드되나요?',
      a: '아니요. 전부 브라우저 안의 JavaScript 로 처리되며 네트워크 요청이 전혀 없습니다. 오프라인에서도 동일하게 동작합니다.',
    },
    {
      q: '변환 후 직접 고쳐야 할 것은 무엇인가요?',
      a: '세 가지입니다. ~ 를 절대 경로로 펼치고(일부 클라이언트는 틸드를 해석하지 않습니다), 상대 경로를 설정 파일 위치 기준으로 바꾸고, API 키 값은 직접 채워야 합니다 — 변환기는 구조만 옮기고 비밀 값은 옮기지 않습니다.',
    },
  ],
};

/** /builder/ 组合生成器 */
export const FAQ_BUILDER: Record<'zh' | 'en' | 'ja' | 'ko', FaqItem[]> = {
  zh: [
    {
      q: '最适合新手的 MCP 组合是什么？',
      a: '三个就够：context7（文档检索，1,227 token）+ playwright（浏览器，4,589 token）+ github（代码操作，3,548 token），合计约 9,400 token，占 200K 的 4.7%。这三个覆盖了查文档、操作页面、读写代码，是日常开发最高频的三件事。',
    },
    {
      q: '为什么推荐 3–5 个而不是更多？',
      a: '因为每个 server 的 JSON Schema 都会全量注入 system prompt。实测中 sentry-mcp 一个就占 70,251 token（35%），firecrawl + notion 两个加起来接近 40,000。装到 8 个以上，光工具定义就可能吃掉一半窗口，留给对话的空间反而不够。',
    },
    {
      q: '"不冲突"是什么意思？',
      a: '指功能重叠度低。比如 playwright 和 chrome-devtools 都是操作浏览器的，同时装两个会有大量重复工具名，模型容易选错；firecrawl 和 exa 都做网页抓取也是同理。生成器会把同类别里 token 更低的优先推荐。',
    },
    {
      q: '生成的配置能直接用吗？',
      a: '可以，但需要替换三处：一是 API Key 的环境变量值（生成器填的是占位符），二是路径里的用户名占位，三是如果你用的是 VS Code，记得键名是 servers 不是 mcpServers。',
    },
  ],
  en: [
    {
      q: 'What is the best MCP set for someone starting out?',
      a: 'Three is enough: context7 (docs lookup, 1,227 tokens) + playwright (browser, 4,589 tokens) + github (code operations, 3,548 tokens) — roughly 9,400 tokens total, 4.7% of 200K. Together they cover reading docs, driving pages and editing code, which is most of everyday work.',
    },
    {
      q: 'Why recommend 3–5 rather than more?',
      a: 'Because every server injects its full JSON Schema into the system prompt. In measured data sentry-mcp alone is 70,251 tokens (35%), and firecrawl + notion together approach 40,000. Past eight servers, tool definitions can eat half the window and leave too little for the conversation.',
    },
    {
      q: 'What does "non-conflicting" mean?',
      a: 'Low functional overlap. playwright and chrome-devtools both drive the browser, so installing both duplicates many tool names and the model picks wrong; firecrawl and exa both scrape pages, same story. The builder prefers the lower-token option within a category.',
    },
    {
      q: 'Can I use the generated config as-is?',
      a: 'Yes, after three edits: replace the API key environment values (the builder writes placeholders), replace the username placeholder in paths, and if you are on VS Code remember the key is servers, not mcpServers.',
    },
  ],
  ja: [
    {
      q: '初心者に最適な MCP の組み合わせは？',
      a: '3 つで十分です：context7（ドキュメント検索、1,227 トークン）+ playwright（ブラウザ、4,589 トークン）+ github（コード操作、3,548 トークン）で合計約 9,400 トークン、200K の 4.7% です。ドキュメント参照・ページ操作・コード編集という日常作業の大部分をカバーします。',
    },
    {
      q: 'なぜ 3〜5 個を推奨するのですか？',
      a: '各サーバーの JSON Schema が system prompt に全量注入されるためです。実測では sentry-mcp 単体で 70,251 トークン（35%）、firecrawl + notion の 2 つで約 40,000 になります。8 個を超えるとツール定義だけでウィンドウの半分を占め、会話に使える余地が不足します。',
    },
    {
      q: '「競合しない」とはどういう意味ですか？',
      a: '機能の重複が少ないという意味です。playwright と chrome-devtools はどちらもブラウザ操作で、同時に入れるとツール名が重複しモデルが誤選択します。firecrawl と exa も同様です。生成器は同カテゴリ内でトークンの少ない方を優先します。',
    },
    {
      q: '生成された設定はそのまま使えますか？',
      a: '3 箇所の置換が必要です：API キーの環境変数値（生成器はプレースホルダを書きます）、パス内のユーザー名プレースホルダ、そして VS Code の場合はキーが mcpServers ではなく servers である点に注意してください。',
    },
  ],
  ko: [
    {
      q: '초보자에게 가장 좋은 MCP 조합은?',
      a: '세 개면 충분합니다: context7(문서 검색, 1,227 토큰) + playwright(브라우저, 4,589 토큰) + github(코드 조작, 3,548 토큰)으로 합계 약 9,400 토큰, 200K 의 4.7% 입니다. 문서 확인, 페이지 조작, 코드 편집이라는 일상 작업의 대부분을 커버합니다.',
    },
    {
      q: '왜 3~5 개를 권장하나요?',
      a: '각 서버의 JSON Schema 가 system prompt 에 전량 주입되기 때문입니다. 실측에서 sentry-mcp 하나가 70,251 토큰(35%)이고 firecrawl + notion 두 개를 합치면 약 40,000 입니다. 8 개를 넘으면 도구 정의만으로 창의 절반을 차지해 대화 공간이 부족해집니다.',
    },
    {
      q: '"충돌하지 않는다"는 무슨 뜻인가요?',
      a: '기능 중복이 적다는 뜻입니다. playwright 와 chrome-devtools 는 둘 다 브라우저를 조작하므로 함께 넣으면 도구 이름이 중복되어 모델이 잘못 선택합니다. firecrawl 과 exa 도 마찬가지입니다. 생성기는 같은 카테고리에서 토큰이 적은 쪽을 우선합니다.',
    },
    {
      q: '생성된 설정을 그대로 쓸 수 있나요?',
      a: '세 곳을 바꾸면 됩니다: API 키 환경 변수 값(생성기는 플레이스홀더를 씁니다), 경로의 사용자 이름 플레이스홀더, 그리고 VS Code 라면 키가 mcpServers 가 아니라 servers 라는 점을 기억하세요.',
    },
  ],
};

