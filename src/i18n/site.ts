/**
 * 四语路由与界面文案。
 *
 * 与主站 tools-farm/src/i18n/site.ts 同构：LANGS + prefix 约定
 * （中文无前缀，其余 /en /ja /ko），langAlternates 生成 hreflang。
 *
 * 与主站的关键差异：主站工具页只做首页/about/privacy 三语，详情页保持英文；
 * 本站在详情页就做真四语 —— 所以这里的 detail 段必须完整，不留半成品。
 */

export type Lang = 'zh' | 'en' | 'ja' | 'ko';

export const LANGS: {
  code: Lang;
  htmlLang: string;
  hreflang: string;
  label: string;
  shortLabel: string;
  prefix: string;
}[] = [
  { code: 'zh', htmlLang: 'zh-Hans', hreflang: 'zh-Hans', label: '简体中文', shortLabel: '中文', prefix: '' },
  { code: 'en', htmlLang: 'en', hreflang: 'en', label: 'English', shortLabel: 'EN', prefix: '/en' },
  { code: 'ja', htmlLang: 'ja', hreflang: 'ja', label: '日本語', shortLabel: '日本語', prefix: '/ja' },
  { code: 'ko', htmlLang: 'ko', hreflang: 'ko', label: '한국어', shortLabel: '한국어', prefix: '/ko' },
];

export const LANG_MAP = new Map(LANGS.map((l) => [l.code, l]));
export const DEFAULT_LANG: Lang = 'zh';

export function langPrefix(lang: Lang): string {
  return LANG_MAP.get(lang)?.prefix ?? '';
}

/**
 * 中文无前缀 → '/daily/2026-12-05/'；英文 → '/en/daily/2026-12-05/'。
 *
 * **必须带尾斜杠**：Cloudflare Pages 的 build.format=directory 会把无尾斜杠的地址
 * 308 重定向到带斜杠版本。内链少一个 `/`，用户每次点击和爬虫每次抓取都多一跳。
 */
function withPrefix(path: string, lang: Lang): string {
  const pre = langPrefix(lang);
  const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
  return clean ? `${pre}/${clean}/` : `${pre || ''}/`;
}

export const homeHref = (lang: Lang) => withPrefix('', lang);
export const dailyHref = (date: string, lang: Lang) => withPrefix(`daily/${date}`, lang);
export const projectHref = (slug: string, lang: Lang) => withPrefix(`p/${slug}`, lang);
export const catHref = (cat: string, lang: Lang) => withPrefix(`c/${cat}`, lang);
export const clientHref = (client: string, lang: Lang) => withPrefix(`for/${client}`, lang);
export const tagHref = (tag: string, lang: Lang) => withPrefix(`t/${tag}`, lang);
/**
 * 实测详情链接。
 *
 * 原来指向 /lab/<slug>/，但那个路径已经 301 到 /p/<slug>/（同一份实测数据
 * 挂两套 URL 会互抢 canonical）。站内链接如果还写 /lab/<slug>/，
 * 每个点击都要多一跳 301 —— 直接指向 /p/ 更干净。
 *
 * 保留这个函数名而不是全站换成 projectHref：调用点多（首页卡片、/lab/
 * 列表、内链区），改一处比改二十处稳。
 */
export const labHref = (slug: string, lang: Lang) => withPrefix(`p/${slug}`, lang);

/**
 * hreflang 全组 + x-default（指向英文，与主站一致）。
 *
 * `langs` 参数用来排除**不可索引**的语言版本：当某个语言页被标了 noindex，
 * 却仍出现在其他语言的 alternate 里，Google 会认为 hreflang 互指关系被破坏。
 * 调用方传入「该页在各语言下都可索引」的列表；默认全语种。
 */
export function langAlternates(site: string, pathWithoutLeadingSlash = '', langs?: Lang[]) {
  // 注意区分 undefined 与空数组：undefined = 没传（默认全语种）；
  // 空数组 = 明确「没有任何可索引语言」，此时不应回退，直接返回空组。
  const allowed = langs === undefined ? LANGS.map((l) => l.code) : langs;
  if (allowed.length === 0) return [];

  const clean = pathWithoutLeadingSlash.replace(/^\/+/, '').replace(/\/+$/, '');
  const url = (lang: Lang) => {
    const pre = langPrefix(lang);
    return clean ? `${site}${pre}/${clean}/` : `${site}${pre || ''}/`;
  };
  const xDefault = allowed.includes('en') ? 'en' : allowed[0];

  return [
    ...allowed.map((code) => ({ hreflang: LANG_MAP.get(code)!.hreflang, href: url(code) })),
    { hreflang: 'x-default', href: url(xDefault) },
  ];
}

/* ────────────────────────── 界面文案 ────────────────────────── */

export const UI: Record<
  Lang,
  {
    siteName: string;
    tagline: string;
    nav: { home: string; daily: string; all: string; clients: string; about: string };
    home: {
      title: string;
      desc: string;
      h1: string;
      lead: string;
      todayFmt: (n: number, total: number, configs: number, probed: number) => string;
      topTitle: string;
      catTitle: string;
      clientTitle: string;
      /** 虚拟客户端（claude-code / codex / gemini-cli）的计数是推断值，脚注必须说明 */
      inferredNote: string;
      /** 首页隐藏 other 分类，必须交代被隐藏的数量，否则分类合计对不上总数 */
      otherNote: string;
      whyTitle: string;
      whyParas: string[];
      latestDaily: string;
    };
    list: {
    title: string;
    desc: (total: number, probed: number) => string;
    empty: string;
    countFmt: (n: number) => string;
    searchPlaceholder: string;
    sortLabel: string;
    sortStars: string;
    sortScore: string;
    sortUpdated: string;
    noMatch: string;
    clear: string;
    onlyConfig: string;
    onlyMcp: string;
  };
    card: { stars: string; updated: string; license: string; view: string; noConfig: string; legendA: string; legendB: string };
    detail: {
      oneLiner: string;
      problem: string;
      clients: string;
      install: string;
      config: string;
      copy: string;
      copied: string;
      status: string;
      lastUpdate: string;
      license: string;
      stars: string;
      openIssues: string;
      archived: string;
      security: string;
      needsApiKey: string;
      runsLocal: string;
      network: string;
      needsRoot: string;
      yes: string;
      no: string;
      unknown: string;
      source: string;
      sourceNote: string;
      alternatives: string;
      fetchedAt: string;
      repo: string;
      transport: string;
    };
    daily: { title: string; desc: string; addedFmt: (n: number) => string; byCategory: string; prev: string; next: string; highlights: string };
    footer: { langLabel: string; dataNote: string; feedback: string; backHome: string };
    notFound: { title: string; h1: string; desc: string; back: string };
  }
> = {
  zh: {
    siteName: 'AI 开源雷达',
    tagline: '每日开源 AI 雷达',
    nav: { home: '今日', daily: '每日汇总', all: '全部项目', clients: '按客户端', about: '关于' },
    home: {
      title: 'AI 开源雷达：MCP 真机实测、配置互转与 Token 计算',
      desc: '每天自动发现新发布的 MCP Server、Agent Skill 与开源 AI 工具，附中文摘要、适用客户端标签、可复制的配置 JSON 与安全维护状态。',
      h1: '每日开源 AI 雷达',
      lead: '每天从 GitHub 公开数据里筛出新发布、真正能用的 MCP Server 与 AI 工具，配好配置 JSON 再发出来。',
      todayFmt: (n, total, configs, probed) => `今日新增 ${n} 个通过质量门槛，已真机实测 ${probed} 个；累计收录 ${total} 个（其中 ${configs} 个可直接复制配置）`,
      topTitle: '今日新收录',
      catTitle: '按分类浏览', clientTitle: '按客户端找 MCP Server',
      inferredNote: '* 按能力推断（能跑该客户端的配置格式），不是仓库自报标签',
      otherNote: '另 {n} 个暂未归类，未在首页展示',
      whyTitle: '为什么这不是又一个 GitHub 列表',
      whyParas: [
        '大多数 MCP 目录站直接搬 GitHub 英文简介，你点进去还得自己翻 README 找配置。这里每条都经过四道门槛：README 完整、近期有提交、有可解析的配置块或安装命令、简介不是空壳——过不了的不会出现在列表里。',
        '能直接配 mcpServers 的项目给出可粘贴的 JSON；纯 CLI 工具（仓库本身没有 JSON 配置）给出可执行的安装命令，并在卡片上标明。不需要你先读完一篇英文 README 才知道能不能用。',
      ],
      latestDaily: '查看最近一期每日汇总 →',
    },
    list: { title: '开源 MCP Server 与 AI 工具大全：按客户端与可复制配置筛选', desc: (total, probed) => `浏览全部 ${total} 个开源 MCP Server 与 AI 工具（${probed} 个真机实测），按分类、客户端（Claude/Cursor/VS Code）与更新时间筛选，复制配置即可接入。`, empty: '暂无符合条件的项目', countFmt: (n) => `共 ${n} 个项目`, searchPlaceholder: '搜索项目名、分类或客户端…', sortLabel: '排序', sortStars: '按 Star', sortScore: '按质量分', sortUpdated: '按最近更新', noMatch: '没有匹配的项目', clear: '清除筛选', onlyConfig: '只看带配置', onlyMcp: '只看真 MCP' },
    card: {
      stars: 'Star',
      updated: '更新',
      license: '协议',
      view: '查看配置',
      noConfig: '配置待补',
      legendA: 'A 档：质量分 ≥70 且 Star ≥100（或当日 Top20），四语全部进索引',
      legendB: 'B 档：通过四道门槛但未达 A，日/韩页暂不索引，等获得搜索展现再升档',
    },
    detail: {
      oneLiner: '一句话说清',
      problem: '解决什么问题',
      clients: '适用客户端',
      install: '安装命令',
      config: '一键配置',
      copy: '复制',
      copied: '已复制',
      status: '维护状态',
      lastUpdate: '最近提交',
      license: '协议',
      stars: 'Star',
      openIssues: '待处理 issue',
      archived: '已归档',
      security: '安全标记',
      needsApiKey: '需要 API Key',
      runsLocal: '本地运行',
      network: '访问网络',
      needsRoot: '需要 root',
      yes: '是',
      no: '否',
      unknown: '未标注',
      source: '原文摘录',
      sourceNote: '以下为仓库 README 原文，未做改写，用于核对上面的摘要。',
      alternatives: '同类替代',
      fetchedAt: '数据抓取于',
      repo: '仓库地址',
      transport: '传输方式',
      missing: '本项目的该语言摘要尚未生成，下面显示仓库基本信息。',
    },
    daily: {
      title: '每日汇总',
      desc: '当日新增并通过质量门槛的开源 AI 项目',
      addedFmt: (n) => `当日新增 ${n} 个项目`, byCategory: '按分类浏览',
      prev: '前一天',
      next: '后一天',
      highlights: '当日看点',
    },
    footer: { langLabel: '语言', dataNote: '数据来自 GitHub 公开 API，每日自动更新。摘要为本站衍生内容，原文版权归各仓库作者。', feedback: '反馈', backHome: '返回首页' },
    notFound: { title: '页面不存在', h1: '页面走丢了（404）', desc: '这个地址没有对应的项目或页面。', back: '返回首页' },
  },
  en: {
    siteName: 'AI Open Radar',
    tagline: 'Daily open-source AI radar',
    nav: { home: 'Today', daily: 'Daily digest', all: 'All projects', clients: 'By client', about: 'About' },
    home: {
      title: 'AI Open-Source Radar: Verified MCP Servers & Config Tools',
      desc: 'New MCP servers, agent skills and open-source AI tools discovered daily, each with a one-line summary, client tags, copy-ready config JSON and maintenance status.',
      h1: 'Daily Open-Source AI Radar',
      lead: 'Every day we scan public GitHub data for newly released MCP servers and AI tools that actually work, then ship the config JSON with them.',
      todayFmt: (n, total, configs, probed) => `${n} passed the quality gate today, ${probed} machine-probed · ${total} curated (${configs} with a paste-ready config)`,
      topTitle: 'Newly added today',
      catTitle: 'Browse by category', clientTitle: 'Find MCP Servers by client',
      inferredNote: "* inferred from capability (can consume that client's config), not a repo-declared tag",
      otherNote: '{n} more are uncategorized and not shown here',
      whyTitle: 'Why this is not another GitHub list',
      whyParas: [
        'Most MCP directories copy the English GitHub blurb and leave you to dig through the README for config. Every entry here passes four gates: complete README, recent commits, a parseable config block **or** install command, and a description that is not an empty shell. Fail any and it never reaches the list.',
        'Projects with a JSON config get a paste-ready mcpServers block; pure CLI tools (no JSON in the repo) get a runnable install command, labelled as such on the card. You do not have to read a full README to find out if it works.',
      ],
      latestDaily: 'See the latest daily digest →',
    },
    list: { title: 'All Open-Source MCP Servers & AI Coding Tools', desc: (total, probed) => `Browse all ${total} open-source MCP Servers and AI tools (${probed} measured on real machines) — filter by category, client (Claude/Cursor/VS Code) and last update, then copy a config to connect.`, empty: 'No projects match these filters', countFmt: (n) => `${n} projects`, searchPlaceholder: 'Search name, category or client…', sortLabel: 'Sort', sortStars: 'By stars', sortScore: 'By quality score', sortUpdated: 'By last update', noMatch: 'No matching projects', clear: 'Clear filters', onlyConfig: 'With config only', onlyMcp: 'MCP servers only' },
    card: {
      stars: 'Stars',
      updated: 'Updated',
      license: 'License',
      view: 'View config',
      noConfig: 'Config pending',
      legendA: 'Tier A: score ≥70 and stars ≥100 (or today’s Top 20); all four languages indexed',
      legendB: 'Tier B: passed the gates but below A; JA/KO stay unindexed until they earn search impressions',
    },
    detail: {
      oneLiner: 'In one line',
      problem: 'What it solves',
      clients: 'Works with',
      install: 'Install',
      config: 'Copy-ready config',
      copy: 'Copy',
      copied: 'Copied',
      status: 'Maintenance',
      lastUpdate: 'Last commit',
      license: 'License',
      stars: 'Stars',
      openIssues: 'Open issues',
      archived: 'Archived',
      security: 'Security flags',
      needsApiKey: 'Needs API key',
      runsLocal: 'Runs locally',
      network: 'Network access',
      needsRoot: 'Needs root',
      yes: 'Yes',
      no: 'No',
      unknown: 'Not stated',
      source: 'Source excerpt',
      sourceNote: 'Verbatim README excerpt, unedited, so you can check the summary above.',
      alternatives: 'Similar projects',
      fetchedAt: 'Data fetched',
      repo: 'Repository',
      transport: 'Transport',
      missing: 'The summary for this language has not been generated yet. Repository basics are shown below.',
    },
    daily: {
      title: 'Daily digest',
      desc: 'Open-source AI projects that passed the quality gate that day',
      addedFmt: (n) => `${n} projects added that day`, byCategory: 'By category',
      prev: 'Previous day',
      next: 'Next day',
      highlights: 'Highlights',
    },
    footer: { langLabel: 'Language', dataNote: 'Data from the public GitHub API, refreshed daily. Summaries are derived content; original copyright belongs to each repository author.', feedback: 'Feedback', backHome: 'Back home' },
    notFound: { title: 'Page not found', h1: 'Page not found (404)', desc: 'This address has no matching project or page.', back: 'Back home' },
  },
  ja: {
    siteName: 'AI オープンソースレーダー',
    tagline: '毎日のオープンソース AI レーダー',
    nav: { home: '今日', daily: '日次まとめ', all: '全プロジェクト', clients: 'クライアント別', about: 'このサイトについて' },
    home: {
      title: 'AI オープンソースレーダー：MCP 実機検証・設定変換・Token計算',
      desc: '新着の MCP サーバー、Agent Skill、オープンソース AI ツールを毎日自動収集。日本語の要約、対応クライアント、コピー可能な設定 JSON、メンテナンス状況を掲載します。',
      h1: '毎日のオープンソース AI レーダー',
      lead: 'GitHub の公開データから、実際に使える新着 MCP サーバーと AI ツールを毎日選別し、設定 JSON と一緒に公開しています。',
      todayFmt: (n, total, configs, probed) => `本日 ${n} 件が品質基準を通過（${probed} 件は実機検証済み）・累計 ${total} 件（うち ${configs} 件は設定をそのまま貼れます）`,
      topTitle: '本日の新規追加',
      catTitle: 'カテゴリから探す', clientTitle: 'クライアント別に MCP Server を探す',
      inferredNote: '* は能力からの推定（そのクライアントの設定形式に対応）で、リポジトリの自己申告タグではない',
      otherNote: '残り {n} 件は未分類のためトップには表示していません',
      whyTitle: 'よくある GitHub リストとの違い',
      whyParas: [
        '多くの MCP ディレクトリは英語の GitHub 説明文をそのまま載せるだけで、設定は README を自分で探す必要があります。当サイトは 4 つの基準（README が十分、最近のコミットあり、設定ブロックまたはインストールコマンドを抽出可能、説明が空でない）をすべて満たしたものだけを掲載します。',
        'mcpServers をそのまま貼れるプロジェクトには JSON を、JSON を持たない純粋な CLI ツールには実行可能なインストールコマンドを（カード上で区別して）掲載しています。英語の README を読み切らなくても使えるか判断できます。',
      ],
      latestDaily: '最新の日次まとめを見る →',
    },
    list: { title: 'プロジェクト一覧', desc: (total, probed) => `オープンソースの MCP Server / AI ツール全 ${total} 件（${probed} 件を実機実測）を一覧。カテゴリ・クライアント（Claude/Cursor/VS Code）・更新日で絞り込み、設定をコピーするだけで接続できます。`, empty: '条件に一致するプロジェクトがありません', countFmt: (n) => `全 ${n} 件`, searchPlaceholder: '名前・カテゴリ・クライアントで検索…', sortLabel: '並び順', sortStars: 'スター順', sortScore: '品質スコア順', sortUpdated: '更新日順', noMatch: '一致するプロジェクトがありません', clear: '絞り込みを解除', onlyConfig: '設定ありのみ', onlyMcp: 'MCP のみ' },
    card: {
      stars: 'スター',
      updated: '更新',
      license: 'ライセンス',
      view: '設定を見る',
      noConfig: '設定未取得',
      legendA: 'A ランク：スコア 70 以上かつスター 100 以上（または当日 Top20）。4 言語すべて索引',
      legendB: 'B ランク：4 基準は通過したが A 未満。日韓ページは検索表示を得るまで索引しません',
    },
    detail: {
      oneLiner: 'ひとことで言うと',
      problem: '解決する課題',
      clients: '対応クライアント',
      install: 'インストール',
      config: '設定（コピー可）',
      copy: 'コピー',
      copied: 'コピーしました',
      status: 'メンテナンス状況',
      lastUpdate: '最終コミット',
      license: 'ライセンス',
      stars: 'スター',
      openIssues: '未対応 issue',
      archived: 'アーカイブ済み',
      security: 'セキュリティ表示',
      needsApiKey: 'API キー必須',
      runsLocal: 'ローカル実行',
      network: 'ネットワーク接続',
      needsRoot: 'root 権限',
      yes: 'はい',
      no: 'いいえ',
      unknown: '未記載',
      source: '原文抜粋',
      sourceNote: '以下はリポジトリ README の原文です（改変なし）。上の要約と照合できます。',
      alternatives: '類似プロジェクト',
      fetchedAt: 'データ取得日時',
      repo: 'リポジトリ',
      transport: 'トランスポート',
      missing: 'この言語の要約はまだ生成されていません。以下はリポジトリの基本情報です。',
    },
    daily: {
      title: '日次まとめ',
      desc: 'その日に品質基準を通過した新着オープンソース AI プロジェクト',
      addedFmt: (n) => `当日 ${n} 件を追加`, byCategory: 'カテゴリ別',
      prev: '前日',
      next: '翌日',
      highlights: '当日の注目点',
    },
    footer: { langLabel: '言語', dataNote: 'データは GitHub 公開 API から毎日自動更新しています。要約は当サイトによる二次生成物で、原文の著作権は各リポジトリ作者に帰属します。', feedback: 'ご意見', backHome: 'ホームへ戻る' },
    notFound: { title: 'ページが見つかりません', h1: 'ページが見つかりません (404)', desc: 'このアドレスに対応するプロジェクトやページはありません。', back: 'ホームへ戻る' },
  },
  ko: {
    siteName: 'AI 오픈소스 레이더',
    tagline: '매일 업데이트되는 오픈소스 AI 레이더',
    nav: { home: '오늘', daily: '일일 요약', all: '전체 프로젝트', clients: '클라이언트별', about: '소개' },
    home: {
      title: 'AI 오픈소스 레이더: MCP 실측 검증·설정 변환·Token 계산기',
      desc: '새로 공개된 MCP 서버, Agent Skill, 오픈소스 AI 도구를 매일 자동 수집합니다. 한국어 요약, 지원 클라이언트, 복사 가능한 설정 JSON, 유지보수 상태를 함께 제공합니다.',
      h1: '매일 업데이트되는 오픈소스 AI 레이더',
      lead: 'GitHub 공개 데이터에서 실제로 쓸 수 있는 신규 MCP 서버와 AI 도구를 매일 선별해 설정 JSON과 함께 올립니다.',
      todayFmt: (n, total, configs, probed) => `오늘 ${n}개가 품질 기준 통과(${probed}개 실측 완료) · 누적 ${total}개 (${configs}개는 설정 바로 붙여넣기 가능)`,
      topTitle: '오늘 새로 추가',
      catTitle: '카테고리별 보기', clientTitle: '클라이언트별 MCP Server 찾기',
      inferredNote: '* 는 능력 기반 추정(해당 클라이언트 설정 형식을 지원)이며 저장소가 직접 표기한 태그가 아님',
      otherNote: '나머지 {n}개는 미분류로 홈에 표시하지 않습니다',
      whyTitle: '또 하나의 GitHub 목록이 아닌 이유',
      whyParas: [
        '대부분의 MCP 디렉터리는 영어 GitHub 소개문만 그대로 옮겨 두고, 설정은 README에서 직접 찾아야 합니다. 이 사이트는 네 가지 기준(README 충실, 최근 커밋 존재, 설정 블록 또는 설치 명령 추출 가능, 설명이 빈 껍데기가 아님)을 모두 통과한 항목만 게재합니다.',
        'mcpServers를 바로 붙일 수 있는 프로젝트에는 JSON을, JSON이 없는 순수 CLI 도구에는 실행 가능한 설치 명령을 (카드에서 구분해) 제공합니다. 영어 README를 끝까지 읽지 않아도 쓸 수 있는지 판단할 수 있습니다.',
      ],
      latestDaily: '최신 일일 요약 보기 →',
    },
    list: { title: '프로젝트 목록', desc: (total, probed) => `오픈소스 MCP Server·AI 도구 ${total}개 전체(실기 실측 ${probed}개)를 한눈에. 카테고리·클라이언트(Claude/Cursor/VS Code)·업데이트 기준으로 필터링하고 설정을 복사해 바로 연결하세요.`, empty: '조건에 맞는 프로젝트가 없습니다', countFmt: (n) => `총 ${n}개`, searchPlaceholder: '이름·분류·클라이언트 검색…', sortLabel: '정렬', sortStars: '스타순', sortScore: '품질 점수순', sortUpdated: '최근 업데이트순', noMatch: '일치하는 프로젝트가 없습니다', clear: '필터 해제', onlyConfig: '설정 있는 것만', onlyMcp: 'MCP만' },
    card: {
      stars: '스타',
      updated: '업데이트',
      license: '라이선스',
      view: '설정 보기',
      noConfig: '설정 미수집',
      legendA: 'A 등급: 점수 70 이상 & 스타 100 이상(또는 당일 Top20). 4개 언어 모두 색인',
      legendB: 'B 등급: 네 기준은 통과했지만 A 미만. 일/한 페이지는 검색 노출을 얻을 때까지 색인하지 않음',
    },
    detail: {
      oneLiner: '한 줄 요약',
      problem: '해결하는 문제',
      clients: '지원 클라이언트',
      install: '설치 명령',
      config: '바로 쓰는 설정',
      copy: '복사',
      copied: '복사됨',
      status: '유지보수 상태',
      lastUpdate: '최근 커밋',
      license: '라이선스',
      stars: '스타',
      openIssues: '미해결 이슈',
      archived: '보관됨',
      security: '보안 표시',
      needsApiKey: 'API 키 필요',
      runsLocal: '로컬 실행',
      network: '네트워크 접근',
      needsRoot: 'root 권한',
      yes: '예',
      no: '아니오',
      unknown: '명시 없음',
      source: '원문 발췌',
      sourceNote: '아래는 저장소 README 원문이며 편집하지 않았습니다. 위 요약과 대조할 수 있습니다.',
      alternatives: '유사 프로젝트',
      fetchedAt: '데이터 수집 시각',
      repo: '저장소',
      transport: '전송 방식',
      missing: '이 언어의 요약은 아직 생성되지 않았습니다. 아래는 저장소 기본 정보입니다.',
    },
    daily: {
      title: '일일 요약',
      desc: '해당 일자에 품질 기준을 통과한 신규 오픈소스 AI 프로젝트',
      addedFmt: (n) => `당일 ${n}개 추가`, byCategory: '카테고리별',
      prev: '이전 날',
      next: '다음 날',
      highlights: '당일 주요 항목',
    },
    footer: { langLabel: '언어', dataNote: '데이터는 GitHub 공개 API에서 매일 자동 갱신됩니다. 요약은 이 사이트가 생성한 2차 저작물이며 원문 저작권은 각 저장소 작성자에게 있습니다.', feedback: '의견 보내기', backHome: '홈으로' },
    notFound: { title: '페이지를 찾을 수 없습니다', h1: '페이지를 찾을 수 없습니다 (404)', desc: '이 주소에 해당하는 프로젝트나 페이지가 없습니다.', back: '홈으로' },
  },
};

export function ui(lang: Lang) {
  return UI[lang];
}

/**
 * 分类的本地化名称。
 * 之前页面直接裸用英文 slug（首页「按分类浏览」显示 agent / dev-tools / other），
 * 中文和日韩用户看到的是英文单词，且无障碍读屏会把「agent」和后面的计数连读成「agent40」。
 */
export const CATEGORY_LABELS: Record<Lang, Record<string, string>> = {
  zh: {
    agent: '智能体',
    'dev-tools': '开发工具',
    data: '数据',
    search: '搜索',
    media: '媒体',
    browser: '浏览器',
    cloud: '云服务',
    productivity: '效率工具',
    other: '其他',
  },
  en: {
    agent: 'Agents',
    'dev-tools': 'Dev tools',
    data: 'Data',
    search: 'Search',
    media: 'Media',
    browser: 'Browser',
    cloud: 'Cloud',
    productivity: 'Productivity',
    other: 'Other',
  },
  ja: {
    agent: 'エージェント',
    'dev-tools': '開発ツール',
    data: 'データ',
    search: '検索',
    media: 'メディア',
    browser: 'ブラウザ',
    cloud: 'クラウド',
    productivity: '生産性',
    other: 'その他',
  },
  ko: {
    agent: '에이전트',
    'dev-tools': '개발 도구',
    data: '데이터',
    search: '검색',
    media: '미디어',
    browser: '브라우저',
    cloud: '클라우드',
    productivity: '생산성',
    other: '기타',
  },
};

export function categoryLabel(cat: string, lang: Lang): string {
  return CATEGORY_LABELS[lang]?.[cat] ?? cat;
}
