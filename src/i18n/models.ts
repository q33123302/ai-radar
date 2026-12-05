/** 模型频道（二期）的四语文案。一期只用到 comingSoon 与字段标签。 */
import type { Lang } from './site';

export const MODEL_UI: Record<
  Lang,
  {
    nav: string;
    title: string;
    desc: string;
    comingSoon: { h1: string; body: string[] };
    list: { countFmt: (n: number) => string; empty: string };
    detail: {
      params: string;
      quant: string;
      vram: string;
      downloads: string;
      likes: string;
      license: string;
      pipeline: string;
      created: string;
      gated: string;
      vramNote: string;
      assumed: string;
      declared: string;
      unknown: string;
    };
  }
> = {
  zh: {
    nav: '模型速查',
    title: '开源模型参数 / 量化 / 显存速查',
    desc: '每日新开源模型的参数量、量化方式与最低显存需求速查表。',
    comingSoon: {
      h1: '模型速查（二期开放）',
      body: [
        '这个频道会把 HuggingFace 每日新开源的模型整理成一张速查表：参数量、量化方式（GGUF / AWQ / GPTQ / FP16…）、以及跑起来需要的显存下限。',
        '一期只做 MCP Server 与 AI 工具雷达，模型数据暂不抓取。二期上线后，同一套四语路由与准入门槛会复用到这里。',
      ],
    },
    list: { countFmt: (n: number) => `共 ${n} 个模型`, empty: '暂无模型数据' },
    detail: {
      params: '参数量',
      quant: '量化方式',
      vram: '显存下限估算',
      downloads: '下载量',
      likes: '点赞',
      license: '协议',
      pipeline: '任务类型',
      created: '创建时间',
      gated: '需授权访问',
      vramNote: '按权重体积 + 8k 上下文 KV cache 余量估算的**下限**，不是推荐配置。',
      assumed: '未标注量化，按 BF16 估算',
      declared: '按仓库标注的量化方式计算',
      unknown: '未标注',
    },
  },
  en: {
    nav: 'Models',
    title: 'Open model parameters / quantization / VRAM quick reference',
    desc: 'Daily table of newly released open models with parameter count, quantization and minimum VRAM.',
    comingSoon: {
      h1: 'Model reference (opening in phase 2)',
      body: [
        'This channel will turn newly released HuggingFace models into a quick-reference table: parameter count, quantization (GGUF / AWQ / GPTQ / FP16…), and the minimum VRAM needed to run them.',
        'Phase 1 only covers MCP servers and AI tools. When phase 2 ships, the same four-language routing and quality gates will be reused here.',
      ],
    },
    list: { countFmt: (n: number) => `${n} models`, empty: 'No model data yet' },
    detail: {
      params: 'Parameters',
      quant: 'Quantization',
      vram: 'Minimum VRAM (estimated)',
      downloads: 'Downloads',
      likes: 'Likes',
      license: 'License',
      pipeline: 'Pipeline',
      created: 'Created',
      gated: 'Gated access',
      vramNote: 'Estimated **lower bound** from weight size plus KV cache for 8k context. Not a recommendation.',
      assumed: 'No quantization declared — estimated as BF16',
      declared: 'Computed from the quantization declared in the repo',
      unknown: 'Not stated',
    },
  },
  ja: {
    nav: 'モデル早見表',
    title: 'オープンモデルのパラメータ・量子化・VRAM 早見表',
    desc: '毎日公開される新モデルのパラメータ数・量子化方式・最低 VRAM をまとめた早見表。',
    comingSoon: {
      h1: 'モデル早見表（第 2 期で公開予定）',
      body: [
        'このチャンネルでは、HuggingFace で毎日公開されるモデルを早見表にまとめます。パラメータ数、量子化方式（GGUF / AWQ / GPTQ / FP16…）、実行に必要な最低 VRAM が並びます。',
        '第 1 期は MCP サーバーと AI ツールのみを扱っており、モデルデータはまだ取得していません。第 2 期の公開時には、同じ 4 言語ルーティングと品質基準をここでも使用します。',
      ],
    },
    list: { countFmt: (n: number) => `全 ${n} モデル`, empty: 'モデルデータはまだありません' },
    detail: {
      params: 'パラメータ数',
      quant: '量子化',
      vram: '最低 VRAM（推定）',
      downloads: 'ダウンロード',
      likes: 'いいね',
      license: 'ライセンス',
      pipeline: 'タスク',
      created: '作成日',
      gated: '承認制',
      vramNote: '重みサイズと 8k コンテキストの KV キャッシュから算出した**下限**です。推奨構成ではありません。',
      assumed: '量子化の記載なし — BF16 として推定',
      declared: 'リポジトリ記載の量子化方式で計算',
      unknown: '未記載',
    },
  },
  ko: {
    nav: '모델 조회',
    title: '오픈 모델 파라미터·양자화·VRAM 조회표',
    desc: '매일 공개되는 신규 모델의 파라미터 수, 양자화 방식, 최소 VRAM을 정리한 표.',
    comingSoon: {
      h1: '모델 조회 (2단계에서 공개)',
      body: [
        '이 채널은 HuggingFace에 매일 공개되는 모델을 조회표로 정리합니다. 파라미터 수, 양자화 방식(GGUF / AWQ / GPTQ / FP16…), 실행에 필요한 최소 VRAM이 함께 표시됩니다.',
        '1단계에서는 MCP 서버와 AI 도구만 다루며 모델 데이터는 아직 수집하지 않습니다. 2단계 공개 시 동일한 4개 언어 라우팅과 품질 기준을 그대로 사용합니다.',
      ],
    },
    list: { countFmt: (n: number) => `총 ${n}개 모델`, empty: '모델 데이터가 아직 없습니다' },
    detail: {
      params: '파라미터 수',
      quant: '양자화',
      vram: '최소 VRAM (추정)',
      downloads: '다운로드',
      likes: '좋아요',
      license: '라이선스',
      pipeline: '태스크',
      created: '생성일',
      gated: '승인 필요',
      vramNote: '가중치 크기와 8k 컨텍스트 KV 캐시로 계산한 **하한**입니다. 권장 사양이 아닙니다.',
      assumed: '양자화 표기 없음 — BF16으로 추정',
      declared: '저장소에 표기된 양자화 방식으로 계산',
      unknown: '표기 없음',
    },
  },
};
