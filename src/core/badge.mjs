/**
 * Shields-style SVG Audit Badge generator for GitHub READMEs.
 * Served at /badge/<owner>--<repo>.svg
 */

const GRADE_COLORS = {
  A: "#16a34a",
  B: "#2563eb",
  C: "#d97706",
  D: "#ea580c",
  F: "#dc2626"
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderAuditBadgeSvg({ grade = "A", score = 100, label = "MCP Security Audit" } = {}) {
  const safeLabel = escapeXml(label);
  const valueText = escapeXml(`Grade ${grade} · ${score}/100`);
  const color = GRADE_COLORS[grade] || "#4b5563";

  const labelWidth = Math.max(96, safeLabel.length * 6.5 + 18);
  const valueWidth = Math.max(88, valueText.length * 6.6 + 18);
  const totalWidth = Math.round(labelWidth + valueWidth);
  const lw = Math.round(labelWidth);
  const vw = Math.round(valueWidth);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${safeLabel}: ${valueText}">
  <title>${safeLabel}: ${valueText}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${lw}" height="20" fill="#1e293b"/>
    <rect x="${lw}" width="${vw}" height="20" fill="${color}"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="11">
    <text aria-hidden="true" x="${lw / 2}" y="15" fill="#010101" fill-opacity=".3">${safeLabel}</text>
    <text x="${lw / 2}" y="14" fill="#fff">${safeLabel}</text>
    <text aria-hidden="true" x="${lw + vw / 2}" y="15" fill="#010101" fill-opacity=".3">${valueText}</text>
    <text x="${lw + vw / 2}" y="14" fill="#fff">${valueText}</text>
  </g>
</svg>`;
}
