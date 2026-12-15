/**
 * Drop-in <mcp-action-bar> Web Component for ai.dengwolai.com/p/<owner>--<repo>/ pages.
 * Matches ai.dengwolai.com warm-light-paper theme, auto-localizes (zh/en/ja/ko),
 * and gracefully handles empty mcpServers configs.
 */

const I18N = {
  zh: {
    title: "一键配置转换 & 安全体检",
    copy: "复制配置",
    copied: "已复制 ✓",
    audit: "安全体检",
    badge: "徽章 / 报告",
    converter: "配置互转器",
    emptyHint: "该项目暂无预设 mcpServers JSON，可直接运行供应链安全体检或前往配置互转器。"
  },
  en: {
    title: "Config Converter & Security Audit",
    copy: "Copy Config",
    copied: "Copied ✓",
    audit: "Security Audit",
    badge: "Badge / Report",
    converter: "Open Converter",
    emptyHint: "No preset mcpServers JSON on this page — run a supply-chain security audit or open the converter."
  },
  ja: {
    title: "設定変換 & セキュリティ診断",
    copy: "設定をコピー",
    copied: "コピー済み ✓",
    audit: "セキュリティ診断",
    badge: "バッジ / レポート",
    converter: "設定コンバーター",
    emptyHint: "このページにはプリセットの mcpServers JSON がありません。セキュリティ診断または変換ツールをご利用ください。"
  },
  ko: {
    title: "설정 변환 & 보안 점검",
    copy: "설정 복사",
    copied: "복사됨 ✓",
    audit: "보안 점검",
    badge: "배지 / 리포트",
    converter: "설정 변환기",
    emptyHint: "이 페이지에는 기본 mcpServers JSON이 없습니다. 보안 점검이나 설정 변환기를 실행해 보세요."
  }
};

function detectLang() {
  const path = typeof location !== "undefined" ? location.pathname : "";
  if (path.startsWith("/en/")) return "en";
  if (path.startsWith("/ja/")) return "ja";
  if (path.startsWith("/ko/")) return "ko";
  const htmlLang = (typeof document !== "undefined" ? document.documentElement.lang : "").toLowerCase();
  if (htmlLang.startsWith("en")) return "en";
  if (htmlLang.startsWith("ja")) return "ja";
  if (htmlLang.startsWith("ko")) return "ko";
  return "zh";
}

function hasNonEmptyServers(raw) {
  try {
    const obj = JSON.parse(raw);
    const map = obj.mcpServers || obj.servers;
    return Boolean(map && typeof map === "object" && Object.keys(map).length > 0);
  } catch {
    return Boolean(raw && raw.trim().length > 2 && !/^\{\s*"mcpServers"\s*:\s*\{\s*\}\s*\}$/.test(raw.trim()));
  }
}

class McpActionBar extends HTMLElement {
  connectedCallback() {
    const repo = this.getAttribute("repo") || "";
    const rawConfig = this.getAttribute("config") || '{"mcpServers":{}}';
    const toolsBase = this.getAttribute("tools-base") || "";
    const slug = repo.replace("/", "--");
    const lang = detectLang();
    const langPrefix = lang === "zh" ? "" : `/${lang}`;
    const t = I18N[lang] || I18N.zh;
    const hasConfig = hasNonEmptyServers(rawConfig);

    const shadow = this.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host {
          display: block;
          margin: 0 0 18px 0;
          font-family: ui-rounded, "SF Pro Rounded", "Nunito", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
        }
        .bar {
          background: #FFFFFF;
          color: #2D2445;
          border: 1px solid #EFE6F4;
          border-radius: 22px;
          padding: 16px 18px;
          box-shadow: 0 12px 30px -16px rgba(76, 46, 110, 0.22);
        }
        .top {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }
        .title {
          font-size: 14px;
          font-weight: 800;
          color: #B8245A;
          letter-spacing: -0.01em;
        }
        .tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        button, a.btn {
          padding: 6px 12px;
          border-radius: 999px;
          border: 1px solid #DFCFE9;
          background: #FDF5F9;
          color: #2D2445;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          text-decoration: none;
          transition: all 0.15s ease;
          font-family: inherit;
        }
        button:hover, a.btn:hover {
          border-color: #FBCAD7;
          background: #FFE3EA;
        }
        button.active {
          background: #D92D66;
          color: #FFFFFF;
          border-color: #D92D66;
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
        }
        a.audit-btn {
          background: #127B60;
          color: #FFFFFF;
          border-color: #127B60;
        }
        a.audit-btn:hover {
          background: #0f6650;
          border-color: #0f6650;
        }
        pre {
          margin: 12px 0 0;
          background: #FDF5F9;
          border: 1px solid #EFE6F4;
          border-radius: 14px;
          padding: 12px 14px;
          font-size: 12px;
          line-height: 1.55;
          overflow: auto;
          color: #2D2445;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }
        .empty-hint {
          margin: 10px 0 0;
          font-size: 13px;
          color: #625A78;
        }
      </style>
      <div class="bar">
        <div class="top">
          <div class="title">${t.title}</div>
          ${hasConfig ? `
          <div class="tabs" id="tabs">
            <button data-client="claude-desktop" class="active">Claude</button>
            <button data-client="cursor">Cursor</button>
            <button data-client="codex">Codex TOML</button>
            <button data-client="vscode">VS Code</button>
            <button data-client="windsurf">Windsurf</button>
            <button data-client="antigravity">Antigravity</button>
          </div>` : ""}
          <div class="actions">
            ${hasConfig ? `<button id="copyBtn">${t.copy}</button>` : `<a class="btn" href="${toolsBase}${langPrefix}/tools/mcp-converter/">${t.converter}</a>`}
            ${repo ? `<a class="btn audit-btn" href="${toolsBase}${langPrefix}/tools/mcp-audit/?repo=${encodeURIComponent(repo)}">${t.audit}</a>` : ""}
            ${slug ? `<a class="btn" href="${toolsBase}/audit/${slug}/">${t.badge}</a>` : ""}
          </div>
        </div>
        ${hasConfig ? `<pre id="code"></pre>` : `<p class="empty-hint">${t.emptyHint}</p>`}
      </div>
    `;

    if (!hasConfig) return;

    const codeEl = shadow.getElementById("code");
    const copyBtn = shadow.getElementById("copyBtn");

    /**
     * 竞态保护：每次切换 tab 自增一次，回调时若序号已过时就直接丢弃。
     *
     * 没有它时点 Codex TOML 会偶发仍显示 JSON —— 页面加载时
     * renderClient("claude-desktop") 的请求还在飞，用户点 codex 发出第二个请求，
     * 若第一个响应后到，就把 TOML 覆盖回 mcpServers JSON。
     * 现象是「点 Cursor / VS Code 好使，点 Codex 有时不好使」，因为是否复现
     * 取决于两次请求谁先回来，和 tab 本身无关。
     */
    let renderSeq = 0;

    const renderClient = async (client) => {
      const seq = ++renderSeq;
      try {
        const res = await fetch(`${toolsBase}/api/convert`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: rawConfig, sourceFormat: "auto", targetFormat: client })
        });
        if (seq !== renderSeq) return; // 已被更新的点击取代，丢弃这个过期响应
        if (res.ok) {
          const data = await res.json();
          if (seq !== renderSeq) return; // await 之后再检查一次（JSON 解析也是异步的）
          codeEl.textContent = data.output;
          return;
        }
      } catch {
        // Fallback to raw display if API unreachable
      }
      if (seq !== renderSeq) return;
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
      copyBtn.textContent = t.copied;
      setTimeout(() => (copyBtn.textContent = t.copy), 1500);
    });

    renderClient("claude-desktop");
  }
}

if (!customElements.get("mcp-action-bar")) {
  customElements.define("mcp-action-bar", McpActionBar);
}
