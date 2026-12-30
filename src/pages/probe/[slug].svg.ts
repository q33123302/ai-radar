import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';

/**
 * /probe/<slug>.svg —— 实测回放「截图」。
 *
 * 内容全部取自 data/lab/<slug>.json（真实探测记录）：启动命令、initialize 的
 * server_info、tools/list 的工具数、o200k_base token、schema 字节、耗时、探测日期。
 * 没有任何手写数值 —— 它是一条可复核的实测凭证的缩略版。
 */
export function getStaticPaths() {
  const dir = path.join(process.cwd(), 'data', 'lab');
  const slugs = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && f !== 'linux-batch.json')
    .map((f) => f.replace(/\.json$/, ''));
  return slugs.map((slug) => ({ params: { slug } }));
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const cut = (s: unknown, n: number) => {
  const t = String(s ?? '');
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

export const GET: APIRoute = async ({ params }) => {
  const slug = String(params.slug ?? '');
  let j: any;
  try {
    j = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'lab', `${slug}.json`), 'utf8'));
  } catch {
    return new Response('not found', { status: 404 });
  }

  const cmd = cut(String(j.command ?? j.repo ?? slug).replace(/\s*\[cloud\]\s*$/, '').trim(), 92);
  const si = j.server_info ?? {};
  const server = cut(`${si.name ?? 'server'}${si.version ? ' ' + si.version : ''}`, 60);
  const proto = cut(si.protocolVersion ?? '—', 24);
  const tools = j.ok ? String(j.real_tool_count ?? '—') : 'failed';
  const tok = j.ok ? `${j.exact_tokens ?? j.approx_tokens ?? '—'} tokens (${j.tokenizer ?? 'est.'})` : String(j.error ?? j.phase ?? 'failed');
  const schema = j.ok ? `${Math.round((Number(j.schema_bytes ?? 0) / 1024) * 10) / 10} KB · ${Number(j.elapsed_ms ?? 0)} ms` : '';
  const date = String(j.probed_at ?? '').slice(0, 16).replace('T', ' ');
  const status = j.ok ? 'ok' : 'failed';
  const color = j.ok ? '#4ade80' : '#f87171';
  const names = (j.real_tool_names ?? []).slice(0, 12).join(' · ');

  const lines = [
    `<tspan fill="#94a3b8">$ </tspan><tspan fill="#e2e8f0">${esc(cmd)}</tspan>`,
    `<tspan fill="#64748b">→</tspan> initialize <tspan fill="#94a3b8">${esc(server)} · protocol ${esc(proto)}</tspan>`,
    `<tspan fill="#64748b">→</tspan> tools/list <tspan fill="${color}">${esc(tools)} tools</tspan><tspan fill="#64748b"> · </tspan><tspan fill="#94a3b8">${esc(tok)}</tspan>`,
    j.ok ? `<tspan fill="#64748b">  </tspan><tspan fill="#94a3b8">${esc(schema)}</tspan>` : '',
  ].filter(Boolean);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="880" height="${j.ok ? 268 : 210}" viewBox="0 0 880 ${j.ok ? 268 : 210}" role="img" aria-label="real probe screenshot ${esc(slug)}">
  <rect width="880" height="${j.ok ? 268 : 210}" rx="12" fill="#0b1220"/>
  <rect x="1" y="1" width="878" height="${j.ok ? 266 : 208}" rx="12" fill="none" stroke="#1e293b"/>
  <circle cx="26" cy="24" r="6" fill="#f87171"/><circle cx="46" cy="24" r="6" fill="#fbbf24"/><circle cx="66" cy="24" r="6" fill="#4ade80"/>
  <text x="88" y="29" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="13" fill="#64748b">ai.dengwolai.com · real probe · ${esc(date)} UTC · ${esc(status)}</text>
  <g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="15" fill="#e2e8f0">
    ${lines.map((l, i) => `<text x="24" y="${70 + i * 30}">${l}</text>`).join('\n    ')}
  </g>
  ${j.ok ? `<text x="24" y="200" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12" fill="#64748b">${esc(cut(names, 100))}</text>
  <text x="24" y="232" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12" fill="#475569">source: data/lab/${esc(slug)}.json · probed ${esc(date)}</text>` : `<text x="24" y="180" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12" fill="#475569">source: data/lab/${esc(slug)}.json</text>`}
</svg>`;

  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
};
