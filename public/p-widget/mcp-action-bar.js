/**
 * Drop-in <mcp-action-bar> Web Component for ai.dengwolai.com/p/<owner>--<repo>/ pages.
 * Turns a passive project description page into an instant multi-client converter & security audit bar.
 *
 * Usage:
 *   <script type="module" src="/p-widget/mcp-action-bar.js"></script>
 *   <mcp-action-bar repo="owner/repo" config='{"mcpServers":{...}}'></mcp-action-bar>
 */

class McpActionBar extends HTMLElement {
  connectedCallback() {
    const repo = this.getAttribute("repo") || "";
    const rawConfig = this.getAttribute("config") || '{"mcpServers":{}}';
    const toolsBase = this.getAttribute("tools-base") || "";
    const slug = repo.replace("/", "--");

    const shadow = this.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { display:block; font-family:system-ui,-apple-system,sans-serif; }
        .bar { background:#0f172a; color:#e2e8f0; border:1px solid #26344f; border-radius:12px; padding:14px 16px; }
        .top { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; }
        .title { font-size:14px; font-weight:700; color:#38bdf8; }
        .tabs { display:flex; flex-wrap:wrap; gap:6px; }
        button { padding:6px 10px; border-radius:6px; border:1px solid #334155; background:#1e293b; color:#e2e8f0; font-size:12px; cursor:pointer; }
        button.active { background:#38bdf8; color:#041322; border-color:#38bdf8; font-weight:700; }
        .actions { display:flex; gap:8px; align-items:center; }
        a.audit-btn { padding:6px 12px; border-radius:6px; background:#16a34a; color:#fff; text-decoration:none; font-size:12px; font-weight:700; }
        pre { margin:0; background:#020617; border:1px solid #1e293b; border-radius:8px; padding:10px 12px; font-size:12px; overflow:auto; color:#cbd5e1; }
      </style>
      <div class="bar">
        <div class="top">
          <div class="title">一键配置转换 &amp; 安全体检</div>
          <div class="tabs" id="tabs">
            <button data-client="claude-desktop" class="active">Claude</button>
            <button data-client="cursor">Cursor</button>
            <button data-client="codex">Codex TOML</button>
            <button data-client="vscode">VS Code</button>
            <button data-client="windsurf">Windsurf</button>
            <button data-client="antigravity">Antigravity</button>
          </div>
          <div class="actions">
            <button id="copyBtn">复制配置</button>
            ${repo ? `<a class="audit-btn" href="${toolsBase}/tools/mcp-audit/?repo=${encodeURIComponent(repo)}">安全体检</a>` : ""}
            ${slug ? `<a href="${toolsBase}/audit/${slug}/" style="color:#94a3b8;font-size:12px;text-decoration:none;">徽章/报告</a>` : ""}
          </div>
        </div>
        <pre id="code"></pre>
      </div>
    `;

    const codeEl = shadow.getElementById("code");
    const copyBtn = shadow.getElementById("copyBtn");
    let currentClient = "claude-desktop";

    const renderClient = async (client) => {
      currentClient = client;
      try {
        const res = await fetch(`${toolsBase}/api/convert`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: rawConfig, sourceFormat: "auto", targetFormat: client })
        });
        if (res.ok) {
          const data = await res.json();
          codeEl.textContent = data.output;
          return;
        }
      } catch {
        // Fallback to raw display if API unreachable
      }
      codeEl.textContent = rawConfig;
    };

    shadow.getElementById("tabs").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-client]");
      if (!btn) return;
      shadow.querySelectorAll("button[data-client]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderClient(btn.dataset.client);
    });

    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(codeEl.textContent);
      copyBtn.textContent = "已复制 ✓";
      setTimeout(() => (copyBtn.textContent = "复制配置"), 1500);
    });

    renderClient(currentClient);
  }
}

if (!customElements.get("mcp-action-bar")) {
  customElements.define("mcp-action-bar", McpActionBar);
}
