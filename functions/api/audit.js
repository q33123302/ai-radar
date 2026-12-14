import { auditText } from "../../src/core/auditor.mjs";
import { scanGitHubRepo } from "../../src/core/github-scanner.mjs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const repo = url.searchParams.get("repo");
    if (!repo) {
      return Response.json({ error: "Missing ?repo=owner/repo parameter." }, { status: 400, headers: CORS_HEADERS });
    }
    const result = await scanGitHubRepo(repo, { githubToken: env?.GITHUB_TOKEN || "" });
    return Response.json(result, { headers: CORS_HEADERS });
  } catch (err) {
    return Response.json({ error: err.message || "Audit failed." }, { status: 400, headers: CORS_HEADERS });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const { repoUrl, content, name = "pasted-config" } = body || {};

    if (repoUrl && String(repoUrl).trim()) {
      const result = await scanGitHubRepo(String(repoUrl).trim(), { githubToken: env?.GITHUB_TOKEN || "" });
      return Response.json(result, { headers: CORS_HEADERS });
    }

    if (content && String(content).trim()) {
      const report = auditText(String(content), String(name));
      return Response.json({ repo: null, slug: null, report }, { headers: CORS_HEADERS });
    }

    return Response.json({ error: "Provide either repoUrl or content." }, { status: 400, headers: CORS_HEADERS });
  } catch (err) {
    return Response.json({ error: err.message || "Audit failed." }, { status: 400, headers: CORS_HEADERS });
  }
}
