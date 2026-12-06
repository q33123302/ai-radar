import type { Lang } from './site';

export interface VsUI {
  nav: string;
  titleTpl: string;
  h1Tpl: string;
  lead: string;
  tableTitle: string;
  cols: Record<string, string>;
  yes: string;
  no: string;
  verdictTitle: string;
  pickA: string;
  pickB: string;
  pickBoth: string;
  configTitle: string;
  copy: string;
  ctaBuilder: string;
  ctaToken: string;
  moreVs: string;
  note: string;
}

export const VS_UI: Record<Lang, VsUI> = {
  zh: {
    nav: '对比',
    titleTpl: '{a} vs {b}',
    h1Tpl: '{a} vs {b}：怎么选',
    lead: '所有数字取自两个仓库的一手数据（star、协议、传输方式、工具数、配置块），不写主观评测。差异项会高亮，方便你按自己的约束挑。',
    tableTitle: '逐项对比',
    cols: {
      stars: 'Star',
      license: '协议',
      transport: '传输方式',
      clients: '支持客户端数',
      tools: '工具数',
      key: '需要 API Key',
      local: '本地运行',
      updated: '最近提交',
    },
    yes: '是',
    no: '否',
    verdictTitle: '怎么选',
    pickA: '如果需要更简单的部署、更少的工具暴露面，选 {a}。',
    pickB: '如果更看重生态活跃度与社区验证，选 {b}。',
    pickBoth: '两者定位有重叠但不冲突，可以同时装——先用组合生成器算一下常驻上下文占用再决定。',
    configTitle: '配置',
    copy: '复制',
    ctaBuilder: '算一下这两个一起装的上下文成本 →',
    ctaToken: '粘贴自己的配置算 token →',
    moreVs: '更多对比',
    note: '数据随每日抓取更新；工具数来自 README 自述，可能与实际版本有偏差。',
  },
  en: {
    nav: 'Compare',
    titleTpl: '{a} vs {b}',
    h1Tpl: '{a} vs {b}: which to pick',
    lead: 'Every number comes from the two repositories directly — stars, license, transport, tool count, config blocks. No opinion pieces. Differing rows are highlighted so you can pick against your own constraints.',
    tableTitle: 'Side by side',
    cols: {
      stars: 'Stars',
      license: 'License',
      transport: 'Transport',
      clients: 'Client support',
      tools: 'Tools',
      key: 'Needs API key',
      local: 'Runs locally',
      updated: 'Last commit',
    },
    yes: 'Yes',
    no: 'No',
    verdictTitle: 'How to choose',
    pickA: 'Pick {a} if you want simpler deployment and a smaller tool surface.',
    pickB: 'Pick {b} if ecosystem activity and community validation matter more.',
    pickBoth: 'They overlap but do not conflict — install both, but run the builder first to check the resident context cost.',
    configTitle: 'Configuration',
    copy: 'Copy',
    ctaBuilder: 'Estimate the context cost of installing both →',
    ctaToken: 'Paste your own config and count tokens →',
    moreVs: 'More comparisons',
    note: 'Data refreshes with the daily crawl; tool counts come from README claims and may drift from the shipped version.',
  },
  ja: {
    nav: '比較',
    titleTpl: '{a} vs {b}',
    h1Tpl: '{a} vs {b}：どちらを選ぶか',
    lead: '数値はすべて 2 つのリポジトリの一次データ（スター・ライセンス・転送方式・ツール数・設定ブロック）から取得しています。主観的な評価は書きません。差分は強調表示します。',
    tableTitle: '項目別比較',
    cols: {
      stars: 'スター',
      license: 'ライセンス',
      transport: '転送方式',
      clients: '対応クライアント数',
      tools: 'ツール数',
      key: 'API キー必須',
      local: 'ローカル実行',
      updated: '最終コミット',
    },
    yes: 'はい',
    no: 'いいえ',
    verdictTitle: '選び方',
    pickA: '導入の簡単さとツール露出の少なさを重視するなら {a}。',
    pickB: 'エコシステムの活発さとコミュニティ実績を重視するなら {b}。',
    pickBoth: '役割は重なりますが競合しません。併用も可能ですが、先に組み合わせ生成器で常駐コンテキストを確認してください。',
    configTitle: '設定',
    copy: 'コピー',
    ctaBuilder: '両方入れた場合のコンテキストコストを計算 →',
    ctaToken: '自分の設定を貼ってトークン計算 →',
    moreVs: '他の比較',
    note: 'データは毎日のクロールで更新されます。ツール数は README の記載に基づくため実装とずれる場合があります。',
  },
  ko: {
    nav: '비교',
    titleTpl: '{a} vs {b}',
    h1Tpl: '{a} vs {b}: 무엇을 고를까',
    lead: '모든 수치는 두 저장소의 1차 데이터(스타, 라이선스, 전송 방식, 도구 수, 설정 블록)에서 가져옵니다. 주관적 평가는 쓰지 않습니다. 차이 나는 항목은 강조 표시합니다.',
    tableTitle: '항목별 비교',
    cols: {
      stars: '스타',
      license: '라이선스',
      transport: '전송 방식',
      clients: '지원 클라이언트 수',
      tools: '도구 수',
      key: 'API 키 필요',
      local: '로컬 실행',
      updated: '최근 커밋',
    },
    yes: '예',
    no: '아니오',
    verdictTitle: '선택 기준',
    pickA: '배포가 단순하고 노출되는 도구가 적은 쪽을 원하면 {a}.',
    pickB: '생태계 활발함과 커뮤니티 검증을 중시하면 {b}.',
    pickBoth: '역할이 겹치지만 충돌하지는 않습니다. 함께 설치해도 되지만, 먼저 조합 생성기로 상주 컨텍스트 비용을 확인하세요.',
    configTitle: '설정',
    copy: '복사',
    ctaBuilder: '둘 다 설치할 때의 컨텍스트 비용 계산 →',
    ctaToken: '내 설정을 붙여 토큰 계산 →',
    moreVs: '더 많은 비교',
    note: '데이터는 매일 크롤링으로 갱신됩니다. 도구 수는 README 기재 기준이라 실제 버전과 다를 수 있습니다.',
  },
};
