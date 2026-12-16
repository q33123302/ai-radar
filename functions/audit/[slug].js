import { scanGitHubRepo } from "../../src/core/github-scanner.mjs";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function onRequestGet({ params, request, env }) {
  const slug = String(params.slug || "").replace(/\/+$/, "");
  const origin = new URL(request.url).origin;

  if (!slug || !slug.includes("--")) {
    return new Response("Invalid audit slug. Expected /audit/owner--repo/", { status: 404 });
  }

  try {
    const data = await scanGitHubRepo(slug, { githubToken: env?.GITHUB_TOKEN || "" });
    const { repo, report, stars, description } = data;
    const badgeUrl = `${origin}/badge/${slug}.svg`;
    const reportUrl = `${origin}/audit/${slug}/`;
    const mdBadge = `[![MCP Security Audit](${badgeUrl})](${reportUrl})`;

    const rows = report.findings.length
      ? report.findings
          .map(
            (f) => `<tr>
              <td><span class="sev sev-${esc(f.severity)}">${esc(f.severity.toUpperCase())}</span></td>
              <td><code style="white-space:nowrap;">${esc(f.ruleId)}</code></td>
              <td><strong>${esc(f.title)}</strong><div class="muted">${esc(f.detail)}</div></td>
              <td><code>${esc(f.file)}:${f.line}</code></td>
              <td><code>${esc(f.evidence)}</code></td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="5" style="text-align:center;color:#127B60;padding:24px;font-weight:600;">No supply-chain, prompt-injection, or exfiltration risks detected in scanned files.</td></tr>`;

    const domains = report.outboundDomains.length
      ? report.outboundDomains
          .map(
            (d) => `<li><code>${esc(d.host)}</code> — <span class="sev sev-${d.risk === "high" ? "critical" : d.risk === "benign" ? "low" : "medium"}">${esc(d.risk)}</span> (${d.count}x)</li>`
          )
          .join("")
      : `<li class="muted">No external outbound URLs detected.</li>`;

    const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(repo)} MCP Security Audit · Grade ${esc(report.grade)} (${report.score}/100)</title>
  <meta name="description" content="Supply-chain security audit for ${esc(repo)}: tool poisoning, prompt injection, unpinned dependencies, and outbound network scan." />
  <link rel="canonical" href="${esc(reportUrl)}" />
  <style>
    :root {
      color-scheme: light;
      --bg:#FFF9F4; --card:#FFFFFF; --inset:#FDF5F9; --fg:#2D2445; --muted:#625A78;
      --line:#EFE6F4; --line-strong:#DFCFE9; --accent:#B8245A; --btn:#D92D66;
      --radius:22px; --radius-sm:14px; --shadow:0 12px 30px -16px rgba(76,46,110,.22);
    }
    * { box-sizing:border-box; }
    body { margin:0; font-family:ui-rounded,"SF Pro Rounded","Nunito","PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif; background:var(--bg); color:var(--fg); line-height:1.65; }
    .site-head { position:sticky; top:0; z-index:20; background:rgba(255,249,244,.92); backdrop-filter:blur(10px); border-bottom:1px solid var(--line); }
    .head-row { max-width:1120px; margin:0 auto; padding:12px 20px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; }
    .brand { display:inline-flex; align-items:center; gap:9px; font-weight:800; color:var(--fg); text-decoration:none; font-size:16px; }
    .brand-mark { width:28px; height:28px; border-radius:8px; }
    .nav { display:flex; flex-wrap:wrap; gap:14px; font-size:14px; }
    .nav a { color:var(--muted); text-decoration:none; font-weight:600; }
    .nav a:hover { color:var(--accent); }
    .wrap { max-width:1120px; margin:0 auto; padding:28px 20px 64px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:var(--radius); padding:22px; margin-bottom:20px; box-shadow:var(--shadow); }
    .top { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:16px; }
    .top h1 { overflow-wrap:anywhere; word-break:break-word; }
    .grade { font-size:32px; font-weight:800; color:var(--accent); }
    .muted { color:var(--muted); font-size:13px; }
    code, pre { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; background:var(--inset); padding:2px 6px; border-radius:8px; font-size:12px; color:var(--fg); overflow-wrap:anywhere; word-break:break-word; }
    pre { padding:14px; overflow-x:auto; border:1px solid var(--line); border-radius:var(--radius-sm); word-break:normal; }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { text-align:left; padding:11px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
    .sev { padding:2px 9px; border-radius:999px; font-size:11px; font-weight:700; display:inline-block; }
    .sev-critical { background:#FFE3EA; color:#C92A20; }
    .sev-high { background:#FFF1DB; color:#8A5D00; }
    .sev-medium { background:#FEF7D6; color:#8A5D00; }
    .sev-low { background:#E2F7F0; color:#127B60; }
    a { color:var(--accent); text-decoration:none; }
    .site-foot { border-top:1px solid var(--line); padding:20px; text-align:center; font-size:13px; color:var(--muted); }
    @media (max-width: 680px) {
      table thead { display:none; }
      table, tbody, tr, td { display:block; width:100%; }
      tr { padding:12px 0; border-bottom:1px solid var(--line); }
      td { padding:4px 0; border-bottom:none; }
    }
  </style>
</head>
<body>
  <header class="site-head">
    <div class="head-row">
      <a class="brand" href="/">
        <img class="brand-mark" src="/logo-mark.svg" alt="" width="28" height="28" />
        <span>AI 开源雷达</span>
      </a>
      <nav class="nav">
        <a href="/">今日</a>
        <a href="/builder/">组合生成器</a>
        <a href="/all/">全部项目</a>
        <a href="/convert/">配置互转</a>
        <a href="/token/">Token 计算器</a>
        <a href="/lab/">实测</a>
        <a href="/tools/mcp-audit/">安全体检</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
    <div class="card top">
      <div>
        <h1 style="margin:0 0 6px;font-size:26px;">${esc(repo)}</h1>
        <div class="muted">${esc(description || "MCP / Agent Repository Security Audit")} ${stars !== null ? `· ★ ${stars}` : ""}</div>
        <div style="margin-top:12px;"><img src="${esc(badgeUrl)}" alt="MCP Security Audit Badge" /></div>
      </div>
      <div style="text-align:right;">
        <div class="grade">Grade ${esc(report.grade)} · ${report.score}/100</div>
        <div class="muted">Risk: ${esc(report.riskLevel.toUpperCase())} · Scanned ${report.filesScanned} files</div>
      </div>
    </div>

    <div class="card">
      <h2 style="margin-top:0;font-size:18px;">README 安全徽章外链代码</h2>
      <p class="muted">将下方 Markdown 粘贴到仓库 <code>README.md</code>，实时展示安全体检评级：</p>
      <pre>${esc(mdBadge)}</pre>
    </div>

    <div class="card">
      <h2 style="margin-top:0;font-size:18px;">体检明细（${report.findings.length} 项发现）</h2>
      <table>
        <thead><tr><th>级别</th><th>规则</th><th>问题描述</th><th>位置</th><th>命中证据</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>

    <div class="card">
      <h2 style="margin-top:0;font-size:18px;">出站网络域名测绘（Outbound Network）</h2>
      <ul>${domains}</ul>
    </div>

    <div class="card">
      <h2 style="margin-top:0;font-size:18px;">Pro / CI 门禁命令</h2>
      <p class="muted">在 GitHub Actions / 本地 CI 中阻断高危供应链变更：</p>
      <pre>${esc(report.proFeaturesSummary.ciGateCommand)}</pre>
    </div>
  </main>
  <footer class="site-foot">AI Radar · MCP &amp; Agent Supply-Chain Security Audit</footer>
</body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=1800"
      }
    });
  } catch (err) {
    return new Response(`Audit failed for ${slug}: ${err.message}`, { status: 404 });
  }
}
