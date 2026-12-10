/** 关于页四语文案。独立成文件，供 /about/ 与 /<lang>/about/ 共用。 */
import type { Lang } from './site';

export const ABOUT: Record<Lang, { title: string; h1: string; paras: string[] }> = {
  zh: {
    title: '关于',
    h1: '关于 AI 开源雷达',
    paras: [
      '这个站每天从 GitHub 公开 API 抓取新发布或近期活跃的 MCP Server、Agent Skill 与开源 AI 工具，经过四道质量门槛筛选后，为通过的项目生成摘要、配置与状态信息。',
      '四道门槛：① README 去徽章后不少于 1500 字符且含安装或配置段；② Star ≥ 20，或 Star ≥ 5 且 60 天内有提交，或 7 天内新建且 Star ≥ 3；③ 简介不少于 40 字符且 topics 命中 mcp/agent/skill/llm 之一；④ README 中能解析出至少一个可执行配置块（mcpServers JSON 或 npx/uvx/docker/pip 安装命令）。任一不通过就不会出现在列表里。',
      '摘要为本站基于 README 原文生成的衍生内容，每条都附原文摘录供核对。项目本身的版权归各仓库作者，本站不镜像任何代码。',
      '运行前请核对。站内的 mcpServers 配置和 npx / uvx / docker / pip 命令都是从各仓库 README 原样提取的，本站不审核也不担保其安全性。MCP Server 会在你的机器上以本地进程运行，通常持有文件读写、网络访问或调用外部 API 的权限。执行前请自行确认仓库来源、代码内容与它要求的环境变量；用途不明的命令不要直接跑。',
      '数据每日更新一次。若发现信息有误或希望移除某个项目，请邮件联系 q77683209@gmail.com。',
    ],
  },
  en: {
    title: 'About',
    h1: 'About AI Open Radar',
    paras: [
      'Every day this site pulls newly released or recently active MCP servers, agent skills and open-source AI tools from the public GitHub API, runs them through four quality gates, and generates summaries, configs and status for whatever passes.',
      'The four gates: (1) README is at least 1500 characters after stripping badges and contains an install or setup section; (2) 20+ stars, or 5+ stars with a commit in the last 60 days, or created within 7 days with 3+ stars; (3) description is at least 40 characters and topics match mcp/agent/skill/llm; (4) at least one parseable config block in the README (mcpServers JSON or an npx/uvx/docker/pip command). Fail any gate and the project never reaches the list.',
      'Summaries are derived content generated from the README, each with a verbatim excerpt so you can check it. Copyright of each project belongs to its authors; no code is mirrored here.',
      'Check before you run. The mcpServers configs and npx / uvx / docker / pip commands shown here are extracted verbatim from each repository README; this site does not audit them or vouch for their safety. An MCP server runs as a local process on your machine and typically holds file read/write, network access, or the ability to call external APIs. Verify the repository, its code and the environment variables it expects before executing anything, and do not run a command whose purpose you do not understand.',
      'Data refreshes once a day. Corrections or removal requests: q77683209@gmail.com.',
    ],
  },
  ja: {
    title: 'このサイトについて',
    h1: 'AI オープンソースレーダーについて',
    paras: [
      'このサイトは毎日、GitHub の公開 API から新着または最近活発な MCP サーバー・Agent Skill・オープンソース AI ツールを取得し、4 つの品質基準を通過したものだけについて要約・設定・状態を生成しています。',
      '4 つの基準：① README がバッジ除去後 1500 文字以上でインストールまたは設定の見出しを含む、② スター 20 以上、またはスター 5 以上かつ 60 日以内にコミット、または 7 日以内に作成されスター 3 以上、③ 説明が 40 文字以上で topics が mcp/agent/skill/llm のいずれかに一致、④ README から実行可能な設定ブロック（mcpServers JSON または npx/uvx/docker/pip コマンド）を 1 つ以上抽出できる。1 つでも満たさない場合は掲載されません。',
      '要約は README 原文を基に当サイトが生成した二次コンテンツで、各項目に原文抜粋を併記しています。プロジェクトの著作権は各作者に帰属し、コードの複製は行いません。',
      '実行前にご確認ください。掲載している mcpServers 設定や npx / uvx / docker / pip コマンドは各リポジトリの README からそのまま抽出したもので、当サイトは内容を監査せず安全性を保証しません。MCP サーバーはお使いのマシン上でローカルプロセスとして動作し、通常ファイルの読み書き・ネットワークアクセス・外部 API の呼び出し権限を持ちます。実行前にリポジトリの出所・コード・必要な環境変数をご自身で確認し、用途の分からないコマンドは実行しないでください。',
      'データは 1 日 1 回更新されます。誤りの指摘や掲載削除のご依頼は q77683209@gmail.com までご連絡ください。',
    ],
  },
  ko: {
    title: '소개',
    h1: 'AI 오픈소스 레이더 소개',
    paras: [
      '이 사이트는 매일 GitHub 공개 API에서 신규 공개되었거나 최근 활발한 MCP 서버, Agent Skill, 오픈소스 AI 도구를 수집하고, 네 가지 품질 기준을 통과한 항목에 대해서만 요약·설정·상태 정보를 생성합니다.',
      '네 가지 기준: ① 배지를 제거한 README가 1500자 이상이고 설치 또는 설정 섹션이 있을 것, ② 스타 20 이상, 또는 스타 5 이상이면서 60일 내 커밋, 또는 7일 내 생성되고 스타 3 이상, ③ 설명이 40자 이상이고 topics가 mcp/agent/skill/llm 중 하나와 일치, ④ README에서 실행 가능한 설정 블록(mcpServers JSON 또는 npx/uvx/docker/pip 명령)을 하나 이상 추출할 수 있을 것. 하나라도 통과하지 못하면 목록에 올라가지 않습니다.',
      '요약은 README 원문을 기반으로 이 사이트가 생성한 2차 저작물이며, 각 항목에 원문 발췌를 함께 표시합니다. 프로젝트 저작권은 각 작성자에게 있으며 코드를 복제하지 않습니다.',
      '실행 전에 확인하세요. 사이트에 표시된 mcpServers 설정과 npx / uvx / docker / pip 명령은 각 저장소 README에서 그대로 추출한 것이며, 이 사이트는 이를 감사하지 않고 안전성을 보증하지 않습니다. MCP 서버는 사용자의 컴퓨터에서 로컬 프로세스로 실행되며 일반적으로 파일 읽기/쓰기, 네트워크 접근, 외부 API 호출 권한을 가집니다. 실행 전에 저장소 출처와 코드, 필요한 환경 변수를 직접 확인하고 용도를 모르는 명령은 실행하지 마세요.',
      '데이터는 하루 한 번 갱신됩니다. 오류 정정이나 게재 삭제 요청은 q77683209@gmail.com 으로 보내주세요.',
    ],
  },
};
