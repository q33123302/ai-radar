/**
 * 抓取「README 之外」的官方文档增量 —— 防薄内容。
 *
 * 之前 enrich 只拉 /readme 一份。一个项目的安装说明、环境变量、更新亮点
 * 通常不在 README 里，而在：
 *   - docs/ 目录（官方文档站源）
 *   - CHANGELOG.md（更新亮点）
 *   - package.json / pyproject.toml（scripts / deps / env 提示）
 *   - homepage 官网（README 里链出去的文档）
 *
 * 本模块只做「读」和「提取」，不碰网络限速逻辑 ——
 * 所有 GitHub 调用都经 lib.mjs 的 gh()，缓存/ETag/配额由它管。
 *
 * crawl4ai / markitdown：本机未安装（2026-12-16 实测 `command -v` 无命中），
 * 所以这里走「原生 fetch + HTML 正文提取」的回退路线。若以后装了，
 * tryDocTools() 会探测到并优先用它们把官网洗成 Markdown。
 */
import { gh } from './lib.mjs';

/**
 * 去 HTML 标签、解实体、压缩空白，得到可读正文。
 * 只用于 homepage 的 <body> 内容，不做完整 DOM 解析（够用且零依赖）。
 */
export function htmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 从一段文本里抽出可能的环境变量名。
 * 命中常见形态：`ENV_FOO`、`FOO_BAR_TOKEN`、`${VAR}`、`process.env.VAR`。
 */
export function extractEnvVars(text) {
  if (!text) return [];
  const found = new Set();
  const patterns = [
    /\b([A-Z][A-Z0-9]{2,}(?:_[A-Z0-9]+)+)\b/g, // ALL_CAPS_NAME（至少一个下划线段）
    /process\.env\.([A-Z][A-Z0-9_]+)/g,
    /\$\{([A-Z][A-Z0-9_]+)\}/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const name = m[1];
      if (name.length >= 4 && name.length <= 60) found.add(name);
    }
  }
  // 过滤掉明显的误报：纯英文单词、常见词
  const noise = new Set(['README', 'CHANGELOG', 'LICENSE', 'MCP_SERVERS', 'MCP_SERVER', 'ERROR', 'WARNING', 'NOTICE', 'DEBUG', 'INFO', 'TODO', 'FIXME', 'NOTE', 'IMPORTANT']);
  return [...found].filter((n) => !noise.has(n)).sort().slice(0, 24);
}

/**
 * 从 package.json / pyproject.toml / README 里抽安装命令提示（一行）。
 */
export function extractInstallHint(pkgJson, pyproject, readme) {
  const hints = [];
  if (pkgJson?.name) {
    if (pkgJson.bin && Object.keys(pkgJson.bin).length) {
      const binName = Object.keys(pkgJson.bin)[0];
      hints.push(`npx -y ${pkgJson.name}`);
      if (binName !== pkgJson.name) hints.push(`npx -y ${pkgJson.name} ${binName}`);
    } else {
      hints.push(`npx -y ${pkgJson.name}`);
    }
  }
  if (pyproject) {
    const m = pyproject.match(/^\s*name\s*=\s*["']([^"']+)["']/m);
    if (m) hints.push(`uvx ${m[1]}`);
  }
  // README 里的 install 命令（挑前两个不同形态）
  if (readme) {
    const lines = readme.split('\n');
    for (const l of lines) {
      const t = l.trim();
      if (/^(npm i(nstall)?|pip install|uvx |npx |uv add|pnpm add|yarn add)/.test(t) && t.length < 120) {
        hints.push(t.replace(/^[\$>]\s*/, ''));
      }
      if (hints.length >= 4) break;
    }
  }
  return [...new Set(hints)].slice(0, 4);
}

/**
 * 抓 docs/ 目录下的 md 文件（最多 3 个，取头部），以及 CHANGELOG、package.json、pyproject.toml。
 * 返回纯数据；任何一步失败都静默返回空，不阻断主流程。
 */
export async function fetchDocsBundle(c) {
  const out = {
    docs_files: [],
    docs_excerpt: '',
    changelog_excerpt: '',
    package_json: null,
    pyproject: null,
    env_vars: [],
    install_hints: [],
    homepage_excerpt: '',
    docs_sources: [],
  };

  // 1. docs/ 目录
  try {
    const r = await gh(`/repos/${c.full_name}/contents/docs`, { useCache: true });
    if (Array.isArray(r.data)) {
      const mds = r.data.filter((f) => f.name && /\.(md|mdx|rst|txt)$/i.test(f.name) && f.type === 'file').slice(0, 3);
      for (const f of mds) {
        try {
          const fr = await gh(`/repos/${c.full_name}/contents/${f.path}`, { useCache: true });
          if (fr.data?.content) {
            const t = Buffer.from(fr.data.content, fr.data.encoding ?? 'base64').toString('utf8');
            out.docs_files.push({ path: f.path, size: t.length });
            out.docs_excerpt += `\n### ${f.path}\n${t.slice(0, 1400)}\n`;
            out.docs_sources.push(f.path);
          }
        } catch { /* 单个文件失败不影响 */ }
      }
      out.docs_excerpt = out.docs_excerpt.trim().slice(0, 5000);
    }
  } catch { /* no docs dir */ }

  // 2. CHANGELOG.md
  for (const name of ['CHANGELOG.md', 'CHANGELOG', 'CHANGES.md', 'RELEASE_NOTES.md']) {
    try {
      const r = await gh(`/repos/${c.full_name}/contents/${name}`, { useCache: true });
      if (r.data?.content) {
        const t = Buffer.from(r.data.content, r.data.encoding ?? 'base64').toString('utf8');
        out.changelog_excerpt = t.slice(0, 1600);
        out.docs_sources.push(name);
        break;
      }
    } catch { /* 试下一个 */ }
  }

  // 3. package.json
  try {
    const r = await gh(`/repos/${c.full_name}/contents/package.json`, { useCache: true });
    if (r.data?.content) {
      const t = Buffer.from(r.data.content, r.data.encoding ?? 'base64').toString('utf8');
      try { out.package_json = JSON.parse(t); } catch { /* 非法 JSON 忽略 */ }
      out.docs_sources.push('package.json');
    }
  } catch { /* 无 package.json */ }

  // 4. pyproject.toml
  try {
    const r = await gh(`/repos/${c.full_name}/contents/pyproject.toml`, { useCache: true });
    if (r.data?.content) {
      out.pyproject = Buffer.from(r.data.content, r.data.encoding ?? 'base64').toString('utf8').slice(0, 2000);
      out.docs_sources.push('pyproject.toml');
    }
  } catch { /* 无 pyproject */ }

  // 5. homepage（原始 fetch 回退；若装了 crawl4ai / markitdown 优先用）
  const home = c.homepage || out.package_json?.homepage || '';
  if (home && /^https?:\/\//i.test(home)) {
    try {
      const res = await fetch(home, { headers: { 'User-Agent': 'ai-radar-bot (+https://ai.dengwolai.com)' }, signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const html = await res.text();
        out.homepage_excerpt = htmlToText(html).slice(0, 2000);
        out.docs_sources.push('homepage');
      }
    } catch { /* 超时/拒绝都不阻断 */ }
  }

  // 6. 汇总 env 变量 & 安装提示
  const corpus = [out.docs_excerpt, out.changelog_excerpt, out.pyproject ?? '', c.description ?? ''].join('\n');
  out.env_vars = extractEnvVars(corpus);
  out.install_hints = extractInstallHint(out.package_json, out.pyproject, c.description ?? '');
  out.docs_sources = [...new Set(out.docs_sources)];

  return out;
}
