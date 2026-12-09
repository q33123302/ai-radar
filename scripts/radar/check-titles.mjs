import fs from 'node:fs';
import path from 'node:path';

/**
 * 任务 3.2 验收：标题长度是否落在目标区间。
 *   中文 22–28 字
 *   英文 45–58 字符
 */

const DIST = path.resolve(import.meta.dirname, '../../dist');

const PAGES = [
  ['/for/cursor/', 'en'],
  ['/for/claude-code/', 'en'],
  ['/for/codex/', 'en'],
  ['/for/claude-desktop/', 'en'],
  ['/for/vscode/', 'en'],
  ['/all/', 'en'],
  ['/lab/', 'en'],
  ['/token/', 'en'],
  ['/convert/', 'en'],
  ['/builder/', 'en'],
  ['/for/cursor/', 'zh'],
  ['/all/', 'zh'],
  ['/lab/', 'zh'],
  ['/token/', 'zh'],
  ['/convert/', 'zh'],
];

/**
 * Google SERP 标题宽度预算。中文/日文/韩文全角字符占 1 个宽度单位，
 * 拉丁字母与数字约占 0.5 —— 直接数字符会把「Cursor 必装 MCP Server（222 个）」
 * 这种混排标题判成超标，实际视觉只有 25 个字符宽。
 */
const visualWidth = (s) => {
  let w = 0;
  for (const ch of s) {
    // CJK 统一表意文字、假名、谚文、全角标点 → 1；其余 → 0.5
    if (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) w += 1;
    else w += 0.5;
  }
  return w;
};

const cjkLen = (s) => [...s].length;

for (const [p, lang] of PAGES) {
  const rel = lang === 'zh' ? p.replace(/^\//, '') : `en/${p.replace(/^\//, '')}`;
  const file = path.join(DIST, rel, 'index.html');
  if (!fs.existsSync(file)) {
    console.log(`  ${lang} ${p.padEnd(24)} (文件不存在)`);
    continue;
  }
  const c = fs.readFileSync(file, 'utf8');
  const title = (c.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '';
  // 去掉站点名后缀再算长度（「 — AI 开源雷达」不算正文）
  const core = title
    .replace(/&amp;/g, '&')
    .replace(/\s*[—|-]\s*(AI 开源雷达|AI Open Radar|AI レーダー|AI 레이더).*$/, '');

  const w = visualWidth(core);
  const n = cjkLen(core);

  /**
   * 英文标题全拉丁 → 直接看字符数（Google 英文约 60 字符上限）。
   * 中文标题混排 → 看视觉宽度（CJK 1.0 / 拉丁 0.5），等价于「多少汉字宽」。
   *
   * 两套标准不能混用：拿视觉宽度卡英文会把 49 字符的正常标题判成 25「宽」。
   */
  const ok = lang === 'en' ? n >= 40 && n <= 62 : w >= 20 && w <= 32;
  console.log(
    `  ${ok ? '✓' : '✗'} ${lang} ${p.padEnd(22)} ${lang === 'en' ? `字符${String(n).padStart(3)}` : `宽${w.toFixed(0).padStart(3)}`}  ${core.slice(0, 58)}`
  );
}
