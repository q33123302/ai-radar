/** 配置互转器四语文案。 */
import type { Lang } from './site';

export const CONVERT_UI: Record<
  Lang,
  {
    nav: string;
    title: string;
    desc: string;
    h1: string;
    lead: string;
    inputLabel: string;
    outputLabel: string;
    targetLabel: string;
    placeholder: string;
    detected: (syntax: string, count: number) => string;
    statusEmpty: string;
    errors: Record<string, string>;
    copy: string;
    copied: string;
    warningsTitle: string;
    privacy: string;
    ruleTitle: string;
    ruleNote: string;
    verifiedFmt: (date: string) => string;
    ruleColTool: string;
    ruleColPath: string;
    ruleColNote: string;
    trySample: string;
  }
> = {
  zh: {
    nav: '配置互转',
    title: 'MCP 配置互转：Claude / Cursor / Codex TOML 本地转换',
    desc: '把 Claude / Cursor / VS Code / Codex / Gemini 的 MCP 配置互相转换，纯浏览器本地完成，绝不上传你的 API Key。',
    h1: 'AI 编程工具配置互转',
    lead: '粘贴任意一家的 MCP 配置，转成另一家的格式。全部在浏览器里完成 —— 配置里常带 API Key，所以这个工具不会发出任何网络请求。',
    inputLabel: '粘贴原始配置',
    outputLabel: '转换结果',
    targetLabel: '目标客户端',
    placeholder: '粘贴 JSON 或 TOML 配置… 例如 {"mcpServers":{"filesystem":{"command":"npx","args":["-y","@modelcontextprotocol/server-filesystem","/tmp"]}}}',
    detected: (syntax, count) => `识别为 ${syntax} · ${count} 个 server`,
    statusEmpty: '等待输入…',
    errors: {
      'invalid-json': 'JSON 解析失败：检查括号、引号与尾逗号',
      'no-servers': '没找到 mcpServers / servers 字段，也不是 TOML 的 [mcp_servers.x]',
      unrecognized: '无法识别格式：请粘贴 JSON 或含 [mcp_servers.x] 的 TOML',
      empty: '',
    },
    copy: '复制',
    copied: '已复制',
    warningsTitle: '转换时注意',
    privacy: '本页所有计算都在你的浏览器内完成，没有任何上传接口。可以断网后继续使用。',
    ruleTitle: '规则文件放哪里',
    ruleNote: '规则文件（CLAUDE.md / AGENTS.md 等）内容是纯文本，不需要转换 —— 但各工具读的文件名不同，放错位置就等于没写。',
    verifiedFmt: (date) => `格式核对于 ${date}，如遇客户端改版请提 issue`,
    ruleColTool: '工具',
    ruleColPath: '文件位置',
    ruleColNote: '说明',
    trySample: '填入示例',
  },
  en: {
    nav: 'Converter',
    title: 'MCP config converter: Claude / Cursor / Codex TOML, locally',
    desc: 'Convert MCP config between Claude / Cursor / VS Code / Codex / Gemini. Runs entirely in your browser; your API keys are never uploaded.',
    h1: 'AI coding tool config converter',
    lead: 'Paste one tool’s MCP config, get another’s format. Everything runs in your browser — configs often carry API keys, so this page makes no network requests.',
    inputLabel: 'Paste source config',
    outputLabel: 'Result',
    targetLabel: 'Target client',
    placeholder: 'Paste JSON or TOML… e.g. {"mcpServers":{"filesystem":{"command":"npx","args":["-y","@modelcontextprotocol/server-filesystem","/tmp"]}}}',
    detected: (syntax, count) => `Detected ${syntax} · ${count} server(s)`,
    statusEmpty: 'Waiting for input…',
    errors: {
      'invalid-json': 'JSON parse failed: check brackets, quotes and trailing commas',
      'no-servers': 'No mcpServers / servers key found, and no TOML [mcp_servers.x] section',
      unrecognized: 'Unrecognized format: paste JSON or TOML containing [mcp_servers.x]',
      empty: '',
    },
    copy: 'Copy',
    copied: 'Copied',
    warningsTitle: 'Watch out',
    privacy: 'Every calculation happens in your browser. There is no upload endpoint. It keeps working offline.',
    ruleTitle: 'Where rule files go',
    ruleNote: 'Rule files (CLAUDE.md, AGENTS.md, …) are plain text and need no conversion — but each tool reads a different filename, so the wrong path means it is simply ignored.',
    verifiedFmt: (date) => `Formats verified ${date}. Open an issue if a client changes its schema`,
    ruleColTool: 'Tool',
    ruleColPath: 'Path',
    ruleColNote: 'Notes',
    trySample: 'Insert sample',
  },
  ja: {
    nav: '設定変換',
    title: 'AI コーディングツール設定変換 — MCP 設定とルールファイルの形式変換',
    desc: 'Claude / Cursor / VS Code / Codex / Gemini の MCP 設定を相互変換。すべてブラウザ内で完結し、API キーは一切送信しません。',
    h1: 'AI コーディングツール設定変換',
    lead: 'あるツールの MCP 設定を貼り付けると、別のツールの形式に変換します。処理はすべてブラウザ内で完結 —— 設定には API キーが含まれることが多いため、このページは一切の通信を行いません。',
    inputLabel: '元の設定を貼り付け',
    outputLabel: '変換結果',
    targetLabel: '変換先クライアント',
    placeholder: 'JSON または TOML を貼り付け… 例 {"mcpServers":{"filesystem":{"command":"npx","args":["-y","@modelcontextprotocol/server-filesystem","/tmp"]}}}',
    detected: (syntax, count) => `${syntax} と判定 · ${count} サーバー`,
    statusEmpty: '入力待ち…',
    errors: {
      'invalid-json': 'JSON の解析に失敗：括弧・引用符・末尾カンマを確認してください',
      'no-servers': 'mcpServers / servers が見つからず、TOML の [mcp_servers.x] でもありません',
      unrecognized: '形式を判別できません：JSON か [mcp_servers.x] を含む TOML を貼ってください',
      empty: '',
    },
    copy: 'コピー',
    copied: 'コピーしました',
    warningsTitle: '変換時の注意',
    privacy: 'このページの計算はすべてブラウザ内で行われ、送信先はありません。オフラインでも動作します。',
    ruleTitle: 'ルールファイルの置き場所',
    ruleNote: 'ルールファイル（CLAUDE.md / AGENTS.md など）は中身がプレーンテキストなので変換不要ですが、ツールごとに読むファイル名が違います。置き場所を間違えると無視されます。',
    verifiedFmt: (date) => `形式は ${date} に確認。クライアント側の変更があれば issue でご連絡ください`,
    ruleColTool: 'ツール',
    ruleColPath: 'ファイル位置',
    ruleColNote: '補足',
    trySample: 'サンプルを入力',
  },
  ko: {
    nav: '설정 변환',
    title: 'AI 코딩 도구 설정 변환 — MCP 설정과 규칙 파일 형식',
    desc: 'Claude / Cursor / VS Code / Codex / Gemini의 MCP 설정을 상호 변환합니다. 전부 브라우저에서 처리하며 API 키를 전송하지 않습니다.',
    h1: 'AI 코딩 도구 설정 변환',
    lead: '한 도구의 MCP 설정을 붙여넣으면 다른 도구의 형식으로 바꿔 줍니다. 모든 계산은 브라우저 안에서 끝납니다 — 설정에는 API 키가 들어 있는 경우가 많아 이 페이지는 어떤 네트워크 요청도 보내지 않습니다.',
    inputLabel: '원본 설정 붙여넣기',
    outputLabel: '변환 결과',
    targetLabel: '대상 클라이언트',
    placeholder: 'JSON 또는 TOML 붙여넣기… 예 {"mcpServers":{"filesystem":{"command":"npx","args":["-y","@modelcontextprotocol/server-filesystem","/tmp"]}}}',
    detected: (syntax, count) => `${syntax} 인식 · 서버 ${count}개`,
    statusEmpty: '입력 대기 중…',
    errors: {
      'invalid-json': 'JSON 파싱 실패: 괄호, 따옴표, 끝 쉼표를 확인하세요',
      'no-servers': 'mcpServers / servers 키가 없고 TOML [mcp_servers.x] 형식도 아닙니다',
      unrecognized: '형식을 인식할 수 없습니다: JSON 또는 [mcp_servers.x]가 포함된 TOML을 붙여넣으세요',
      empty: '',
    },
    copy: '복사',
    copied: '복사됨',
    warningsTitle: '변환 시 주의',
    privacy: '이 페이지의 모든 계산은 브라우저에서 이루어지며 전송 기능이 없습니다. 오프라인에서도 동작합니다.',
    ruleTitle: '규칙 파일 위치',
    ruleNote: '규칙 파일(CLAUDE.md / AGENTS.md 등)은 내용이 일반 텍스트라 변환이 필요 없지만, 도구마다 읽는 파일 이름이 다릅니다. 위치가 틀리면 그냥 무시됩니다.',
    verifiedFmt: (date) => `형식 확인일 ${date}. 클라이언트 사양이 바뀌면 알려주세요`,
    ruleColTool: '도구',
    ruleColPath: '파일 위치',
    ruleColNote: '설명',
    trySample: '예시 입력',
  },
};
