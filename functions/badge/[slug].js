import { scanGitHubRepo } from "../../src/core/github-scanner.mjs";
import { renderAuditBadgeSvg } from "../../src/core/badge.mjs";

export async function onRequestGet({ params, env }) {
  const rawSlug = String(params.slug || "").replace(/\.svg$/i, "");
  if (!rawSlug || !rawSlug.includes("--")) {
    const svg = renderAuditBadgeSvg({ grade: "?", score: 0, label: "MCP Audit Invalid" });
    return new Response(svg, {
      status: 400,
      headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  try {
    const { report } = await scanGitHubRepo(rawSlug, { githubToken: env?.GITHUB_TOKEN || "" });
    const svg = renderAuditBadgeSvg({ grade: report.grade, score: report.score });
    return new Response(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600"
      }
    });
  } catch {
    const svg = renderAuditBadgeSvg({ grade: "?", score: 0, label: "MCP Audit Unavailable" });
    return new Response(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300"
      }
    });
  }
}
