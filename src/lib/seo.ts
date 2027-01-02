/**
 * 分类页 / 客户端页的标题与描述生成。
 *
 * 为什么必须单独写：原来 `/c/browser/` 的 title 是 `browser — AI 开源雷达`、
 * `/for/cursor/` 的 desc 是 `适用客户端: cursor`。这种标题就算排到首页前 5，
 * 点击率也接近 0 —— 用户搜的是「cursor mcp server」，不是「cursor」。
 *
 * 公式：核心搜索词 + 具体数量 / 代表工具 + 差异化钩子（可复制配置 / 免翻文档）。
 */
import { CATEGORY_LABELS, type Lang } from '../i18n/site';

/** 客户端的可读名（URL slug → 展示名） */
export const CLIENT_LABEL: Record<string, string> = {
  'claude-desktop': 'Claude Desktop',
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  vscode: 'VS Code',
  cline: 'Cline',
  windsurf: 'Windsurf',
  /**
   * `cli` 是「任意命令行客户端」的统称，已有独立的 `/for/codex/` 页面。
   *
   * 这里必须用**语言中立**的写法：CLIENT_LABEL 是四语共用的，
   * 写「CLI 通用」会让英文页标题变成 "Best MCP Servers for CLI 通用"。
   */
  cli: 'CLI',
  codex: 'Codex',
  'gemini-cli': 'Gemini CLI',
};

export function clientLabel(slug: string): string {
  return CLIENT_LABEL[slug] ?? slug;
}

/**
 * 各客户端的 MCP 配置文件路径与格式要点。
 *
 * 这是 `/for/*` 页面最有价值的部分 —— 搜「cursor mcp 配置」的人要的就是这句话，
 * 而不是一堆项目卡片。内容与 `/convert/` 的格式表保持同一套口径。
 */
export const CLIENT_CONFIG: Record<string, { path: string; syntax: string; note: Record<Lang, string> }> = {
  'claude-desktop': {
    path: 'claude_desktop_config.json',
    syntax: 'JSON · mcpServers',
    note: {
      zh: 'Windows 在 %APPDATA%\\Claude\\，macOS 在 ~/Library/Application Support/Claude/。改完需重启 Claude Desktop 才生效。',
      en: 'Windows: %APPDATA%\\Claude\\; macOS: ~/Library/Application Support/Claude/. Restart Claude Desktop after editing.',
      ja: 'Windows は %APPDATA%\\Claude\\、macOS は ~/Library/Application Support/Claude/。編集後は Claude Desktop の再起動が必要です。',
      ko: 'Windows는 %APPDATA%\\Claude\\, macOS는 ~/Library/Application Support/Claude/. 수정 후 Claude Desktop 재시작 필요.',
    },
  },
  'claude-code': {
    path: '.mcp.json',
    syntax: 'JSON · mcpServers',
    note: {
      zh: '项目级配置放在仓库根目录；也可用 `claude mcp add` 命令写入。与 Claude Desktop 共用同一份格式。',
      en: 'Project-level file at the repo root; or use `claude mcp add`. Same format as Claude Desktop.',
      ja: 'プロジェクト直下に置くか `claude mcp add` で追加。Claude Desktop と同じ形式です。',
      ko: '저장소 루트에 두거나 `claude mcp add`로 추가. Claude Desktop과 같은 형식입니다.',
    },
  },
  cursor: {
    path: '.cursor/mcp.json',
    syntax: 'JSON · mcpServers',
    note: {
      zh: '项目级在 .cursor/mcp.json，全局在 ~/.cursor/mcp.json。远程服务用 `url` 字段。',
      en: 'Project: .cursor/mcp.json; global: ~/.cursor/mcp.json. Remote servers use the `url` field.',
      ja: 'プロジェクトは .cursor/mcp.json、グローバルは ~/.cursor/mcp.json。リモートは `url` を使用。',
      ko: '프로젝트는 .cursor/mcp.json, 전역은 ~/.cursor/mcp.json. 원격은 `url` 사용.',
    },
  },
  vscode: {
    path: '.vscode/mcp.json',
    syntax: 'JSON · servers (not mcpServers)',
    note: {
      zh: '⚠️ VS Code 的根键是 `servers`，不是 `mcpServers` —— 直接粘 Cursor 的配置会失效，用 /convert/ 转一下。',
      en: '⚠️ VS Code uses `servers`, not `mcpServers` — pasting a Cursor config will silently fail. Convert it first.',
      ja: '⚠️ VS Code のルートキーは `servers` です（`mcpServers` ではありません）。Cursor の設定をそのまま貼ると動きません。',
      ko: '⚠️ VS Code의 루트 키는 `servers`입니다 (`mcpServers` 아님). Cursor 설정을 그대로 붙이면 동작하지 않습니다.',
    },
  },
  codex: {
    path: '~/.codex/config.toml',
    syntax: 'TOML · [mcp_servers.x]',
    note: {
      zh: 'Codex 用 TOML：`[mcp_servers.名字]`，远程服务靠 `url` 识别、自定义头写 `http_headers`。不支持 JSON。',
      en: 'Codex uses TOML: `[mcp_servers.name]`. Remote servers are detected by `url`; custom headers go in `http_headers`. No JSON.',
      ja: 'Codex は TOML：`[mcp_servers.名前]`。リモートは `url` で判定し、ヘッダは `http_headers` に書きます。',
      ko: 'Codex는 TOML: `[mcp_servers.이름]`. 원격은 `url`로 판별하고 헤더는 `http_headers`에 씁니다.',
    },
  },
  'gemini-cli': {
    path: '~/.gemini/settings.json',
    syntax: 'JSON · mcpServers (httpUrl for remote)',
    note: {
      zh: 'Gemini CLI 的远程服务字段是 `httpUrl`，不是 `url` —— 这是它和其他 JSON 客户端最大的差异。',
      en: 'Gemini CLI uses `httpUrl` for remote servers instead of `url` — its main difference from other JSON clients.',
      ja: 'Gemini CLI のリモートは `httpUrl` フィールドです（`url` ではありません）。他の JSON クライアントとの最大の違いです。',
      ko: 'Gemini CLI의 원격 필드는 `httpUrl`입니다 (`url` 아님). 다른 JSON 클라이언트와의 가장 큰 차이.',
    },
  },
  windsurf: {
    path: '~/.codeium/windsurf/mcp_config.json',
    syntax: 'JSON · mcpServers (serverUrl for remote)',
    note: {
      zh: 'Windsurf 的远程服务字段是 `serverUrl`，不是 `url`。',
      en: 'Windsurf uses `serverUrl` for remote servers, not `url`.',
      ja: 'Windsurf のリモートは `serverUrl`（`url` ではありません）。',
      ko: 'Windsurf의 원격 필드는 `serverUrl`입니다 (`url` 아님).',
    },
  },
  cline: {
    path: 'VS Code extension settings',
    syntax: 'JSON · mcpServers (set via UI)',
    note: {
      zh: 'Cline 在扩展设置里填 MCP 配置，不走本地文件。格式与 Claude Desktop 一致。',
      en: 'Cline takes MCP config through its extension settings panel, not a local file. Same shape as Claude Desktop.',
      ja: 'Cline は拡張機能の設定パネルから入力します（ローカルファイルではありません）。形式は Claude Desktop と同じです。',
      ko: 'Cline은 확장 설정 패널에서 입력합니다(로컬 파일 아님). 형식은 Claude Desktop과 같습니다.',
    },
  },
  cli: {
    path: 'command line',
    syntax: 'JSON / TOML / CLI flags',
    note: {
      zh: '通用 CLI 客户端（Claude Code、Codex、Gemini CLI 等）都能跑 stdio 与 http 两类 MCP。',
      en: 'Any CLI client (Claude Code, Codex, Gemini CLI) can run both stdio and http MCP servers.',
      ja: 'CLI クライアント（Claude Code / Codex / Gemini CLI など）は stdio と http の両方を扱えます。',
      ko: 'CLI 클라이언트(Claude Code, Codex, Gemini CLI 등)는 stdio와 http 모두 실행할 수 있습니다.',
    },
  },
};

/** 客户端页 title / desc / h1 / intro */
export function clientSeo(client: string, total: number, withConfig: number, lang: Lang) {
  const name = clientLabel(client);

  /**
   * 配置文件名的正确说法：Codex 用 `config.toml`、Gemini CLI 用 `settings.json`、
   * Claude Code 用 `.mcp.json`，其余是 `mcp.json`。
   * 统一写 `mcp.json` 会让 Codex 用户以为找错页面。
   */
  const fileName =
    client === 'codex'
      ? 'config.toml'
      : client === 'gemini-cli'
        ? 'settings.json'
        : client === 'claude-code'
          ? '.mcp.json'
          : client === 'claude-desktop'
            ? 'claude_desktop_config.json'
            : client === 'windsurf'
              ? 'mcp_config.json'
              : 'mcp.json';

  const T = {
    zh: {
      title: `${name} MCP 清单：${total} 个`,
      desc: `${name} 能用的 MCP Server 清单：${total} 个已过质量门槛，其中 ${withConfig} 个带可直接粘贴的配置。含工具数、上下文占用与安全标记，复制即用，不用翻英文 README。`,
      h1: `${name} MCP Server 推荐清单`,
      intro: `共 ${total} 个通过质量门槛，其中 ${withConfig} 个带可复制配置。点卡片看配置，或用下方筛选只挑「带配置」的。`,
    },
    en: {
      title: `${name} MCP Servers: ${total} (${withConfig} Ready)`,
      desc: `${total} MCP servers that work with ${name}, ${withConfig} with a paste-ready config. Tool counts, context cost and security flags included — no need to dig through English READMEs.`,
      h1: `Best MCP Servers for ${name}`,
      intro: `${total} servers passed the quality gates, ${withConfig} with a copy-ready config (${fileName}). Open a card for the config, or use the filters.`,
    },
    ja: {
      title: `${name} 向け MCP Server おすすめ（${total} 件・${withConfig} 件は ${fileName} にコピー可）`,
      desc: `${name} で使える MCP Server ${total} 件。うち ${withConfig} 件はそのまま貼れる設定付き。ツール数・コンテキスト消費・セキュリティ表示も掲載。`,
      h1: `${name} 向け MCP Server 一覧`,
      intro: `品質基準を通過した ${total} 件のうち、${withConfig} 件にコピー可能な設定（${fileName}）があります。`,
    },
    ko: {
      title: `${name}용 MCP Server 추천 (${total}개, ${withConfig}개 ${fileName} 복사 가능)`,
      desc: `${name}에서 쓸 수 있는 MCP Server ${total}개. 그중 ${withConfig}개는 바로 붙여넣을 수 있는 설정이 있습니다.`,
      h1: `${name}용 MCP Server 목록`,
      intro: `품질 기준을 통과한 ${total}개 중 ${withConfig}개에 복사 가능한 설정(${fileName})이 있습니다.`,
    },
  }[lang];

  return T;
}

/** 分类页的本地化名称与 SEO 文案 */
export function categorySeo(cat: string, total: number, withConfig: number, lang: Lang) {
  // 分类的「核心搜索词」—— 用真实开发者会搜的说法，而不是 agent/other 这种内部 slug
  const KEY: Record<string, Record<string, string>> = {
    browser: {
      zh: '浏览器自动化 MCP Server',
      en: 'Browser Automation MCP Servers',
      ja: 'ブラウザ自動化 MCP Server',
      ko: '브라우저 자동화 MCP Server',
    },
    'dev-tools': {
      zh: '代码与 Git MCP Server',
      en: 'DevTools & Git MCP Servers',
      ja: '開発ツール・Git MCP Server',
      ko: '개발 도구 & Git MCP Server',
    },
    data: {
      zh: '数据库与知识图谱 MCP Server',
      en: 'Database & Knowledge Graph MCP Servers',
      ja: 'データベース・知識グラフ MCP Server',
      ko: '데이터베이스 & 지식 그래프 MCP Server',
    },
    search: {
      zh: '搜索与文档检索 MCP Server',
      en: 'Search & Documentation MCP Servers',
      ja: '検索・ドキュメント検索 MCP Server',
      ko: '검색 & 문서 조회 MCP Server',
    },
    media: {
      zh: '多媒体处理 MCP Server 与 AI 工具',
      en: 'Media Processing MCP Servers & AI Tools',
      ja: 'メディア処理 MCP Server',
      ko: '미디어 처리 MCP Server',
    },
    cloud: {
      zh: '云服务与部署 MCP Server',
      en: 'Cloud & Deployment MCP Servers',
      ja: 'クラウド・デプロイ MCP Server',
      ko: '클라우드 & 배포 MCP Server',
    },
    agent: {
      zh: 'AI Agent 与编排工具',
      en: 'AI Agents & Orchestration Tools',
      ja: 'AI エージェント・オーケストレーション',
      ko: 'AI 에이전트 & 오케스트레이션',
    },
    productivity: {
      zh: '效率工具 MCP Server',
      en: 'Productivity MCP Servers',
      ja: '生産性 MCP Server',
      ko: '생산성 MCP Server',
    },
    other: {
      zh: '其他开源 AI 工具',
      en: 'Other Open-Source AI Tools',
      ja: 'その他のオープンソース AI ツール',
      ko: '기타 오픈소스 AI 도구',
    },
  };

  const key = KEY[cat]?.[lang] ?? cat;
  const suffix = {
    zh: `· ${total} 个，${withConfig} 可复制`,
    en: ` (${total} · ${withConfig} ready)`,
    ja: `・${total} 件、${withConfig} 設定可`,
    ko: ` (${total}개 · ${withConfig} 복사 가능)`,
  }[lang];

  const desc = {
    zh: `${key}推荐：${total} 个已过质量门槛，其中 ${withConfig} 个带可直接粘贴的 mcpServers 配置。含工具数、上下文占用与是否需 API Key。`,
    en: `${key}: ${total} entries passed the quality gates, ${withConfig} with a paste-ready mcpServers config. Tool counts, context cost and API-key requirements included.`,
    ja: `${key}：品質基準を通過した ${total} 件、うち ${withConfig} 件はそのまま貼れる mcpServers 設定付き。`,
    ko: `${key}: 품질 기준을 통과한 ${total}개, 그중 ${withConfig}개는 바로 붙여넣을 수 있는 mcpServers 설정이 있습니다.`,
  }[lang];

  return { key, title: `${key}${suffix}`, desc };
}

/**
 * /p/<slug>/ 的标题与描述。
 *
 * 历史问题：title 曾是裸仓库名（`github/github-mcp-server`），中英一样、无搜索词。
 * 改过一版带 MCP 意图词，但完整仓库名太长（`ChromeDevTools/chrome-devtools-mcp`
 * 有 33 字符），中文 title 直接冲到 51 字 —— 全站 338 页没一个进 30 字以内。
 *
 * 现在：超过 20 字符的仓库名一律只留 repo name，
 * 中文 ≤30 字、英文 ≤60 字符都有余量放「实测规格」这个真差异点。
 */
export function projectSeo(
  repoFullName: string,
  lang: Lang,
  probe?: { real_tool_count?: number | null; exact_tokens?: number | null; ok?: boolean } | null,
  /**
   * 未实测页的差异化来源。不传就退回通用模板 —— 219 个未实测页共用同一句
   * 「xxx MCP 配置与安装」在 SERP 里等于没有标题，加了分类词才有一点区分度。
   */
  category?: string | null
): { title: string; desc: string } {
  const probed = Boolean(probe?.ok && probe?.exact_tokens);
  const tools = probe?.real_tool_count ?? null;
  const tok = probe?.exact_tokens ?? null;
  const tokStr = tok == null ? '' : tok >= 1000 ? `${(tok / 1000).toFixed(1)}k` : String(tok);

  // 超过 20 字符的仓库名只留 repo name —— 光名字就吃掉整个标题预算不值
  const [, name] = repoFullName.split('/');
  const short = name && repoFullName.length > 20 ? name : repoFullName;

  /**
   * 名字本身已含 mcp 时不再追加，否则出现 `weather-mcp MCP 配置与安装`。
   * 仓库名里 mcp 可能出现在任何位置（mcp-memory-service / weather-mcp），
   * 所以用忽略大小写的包含判断，不是前缀判断。
   */
  const nameHasMcp = /mcp/i.test(short);

  const catLabel = category ? (CATEGORY_LABELS[lang]?.[category] ?? '') : '';
  // 分类后缀：有分类才加，没分类就是空串（不硬编「其他类」）
  const catSuffixZh = catLabel ? `（${catLabel}）` : '';
  const catSuffixJa = catLabel ? `（${catLabel}）` : '';
  const catSuffixKo = catLabel ? ` (${catLabel})` : '';
  const catSuffixEn = catLabel ? ` · ${catLabel}` : '';

  // 2027-01-02：GSC 曝光最高页（108 展示 / 0 点击 / 均位 7.3）——标题按搜索词
  // "gemini local master hub" 重写，突出「让 Gemini 用上本地 53 个工具」。
  if (lang === 'en' && repoFullName === '441777523/gemini-local-master-hub') {
    return {
      title: 'gemini local master hub: 53 local tools for Gemini',
      desc: 'gemini local master hub turns Gemini web/desktop into a local agent: 53 tools for files, shell, browser and desktop. npx setup, 13.3k tokens, measured pitfalls.',
    };
  }

  if (lang === 'zh') {
    return probed
      ? {
          title: `${short} 实测：${tools} 工具 / ${tokStr} Token`,
          /*
           * SERP 只显示约 155–160 个半角单位，超出的部分永远看不到。
           * 原来这句 163 单位，尾巴「与踩坑记录」被 Google 截掉，等于白写。
           * 现在压到约 145：「可复制 mcpServers JSON」+ 三个客户端名保留，
           * 「完整工具清单」保留，删掉重复的「真机实测返回」和「配置写法」措辞。
           */
          desc: `${short} 实测 ${tools} 工具 / ${tokStr} token（o200k_base）。附 mcpServers JSON、Cursor / Claude / Codex 配置与完整工具清单。`,
        }
      : {
          title: `${short}${nameHasMcp ? '' : ' MCP'} 配置与安装${catSuffixZh}`,
          desc: `${short} 的 MCP 配置：mcpServers JSON、安装命令，支持 Cursor / Claude Desktop / VS Code / Codex，附替代方案。`,
        };
  }

  if (lang === 'ja') {
    return probed
      ? {
          title: `${short} 実測：${tools} ツール / ${tokStr} トークン`,
          desc: `${short} 実測 ${tools} ツール / 常駐 ${tokStr} トークン（o200k_base）。mcpServers 設定、Cursor / Claude / Codex 対応、ツール一覧付き。`,
        }
      : {
          title: `${short}${nameHasMcp ? '' : ' — MCP'} 設定と導入手順${catSuffixJa}`,
          desc: `${short} の MCP 設定 JSON、インストールコマンド、対応クライアント（Cursor / Claude Desktop / VS Code / Codex）。`,
        };
  }

  if (lang === 'ko') {
    return probed
      ? {
          title: `${short} 실측: ${tools}개 도구 / ${tokStr} 토큰`,
          desc: `${short} 실측 ${tools}개 도구 / 상주 ${tokStr} 토큰(o200k_base). mcpServers 설정, Cursor / Claude / Codex 대응, 도구 목록 포함.`,
        }
      : {
          title: `${short}${nameHasMcp ? '' : ' MCP'} 설정 및 설치${catSuffixKo}`,
          desc: `${short} 의 MCP 설정 JSON, 설치 명령, 지원 클라이언트(Cursor / Claude Desktop / VS Code / Codex).`,
        };
  }

  return probed
    ? {
        title: `${short} MCP: ${tools} ${tools === 1 ? 'Tool' : 'Tools'}, ${tokStr} Tokens`,
        desc: `${short} measured live: ${tools} ${tools === 1 ? 'tool' : 'tools'}, ${tokStr} tokens (o200k_base). Copy-ready mcpServers JSON for Cursor / Claude / Codex, plus the full tool list.`,
      }
    : {
        title: `${short}${nameHasMcp ? ':' : ' MCP:'} Setup & Config${catSuffixEn}`,
        desc: `${short} MCP configuration: mcpServers JSON, install command, Cursor / Claude Desktop / VS Code / Codex support, and alternatives.`,
      };
}

/**
 * /vs/<pair>/ 的标题。
 *
 * 原来中英文共用同一个 titleTpl，内容完全一样 —— 对比页本该是
 * 「两个工具怎么选」的场景词，重复标题等于把中英文两个市场都浪费。
 */
export function vsSeo(nameA: string, nameB: string, lang: Lang): { title: string; desc: string } {
  if (lang === 'zh') {
    return {
      title: `${nameA} vs ${nameB}：工具数与配置对比`,
      desc: `${nameA} 和 ${nameB} 的实测对比：工具数、常驻 token、配置方式与适用场景，帮你决定装哪个。`,
    };
  }
  if (lang === 'ja') {
    return {
      title: `${nameA} vs ${nameB}：MCP 比較`,
      desc: `${nameA} と ${nameB} の実測比較：ツール数、常駐トークン、設定方法、使い分け。`,
    };
  }
  if (lang === 'ko') {
    return {
      title: `${nameA} vs ${nameB}: MCP 서버 비교`,
      desc: `${nameA} 와 ${nameB} 실측 비교: 도구 수, 상주 토큰, 설정 방법, 선택 기준.`,
    };
  }
  return {
    title: `${nameA} vs ${nameB}: MCP Comparison`,
    desc: `Measured comparison of ${nameA} and ${nameB}: tool counts, resident tokens, config, and which to install.`,
  };
}
