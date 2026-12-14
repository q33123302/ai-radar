import { auditArtifacts } from "./auditor.mjs";

const PRIORITY_FILES = [
  "mcp.json",
  ".cursor/mcp.json",
  "package.json",
  "pyproject.toml",
  "SKILL.md",
  "AGENTS.md",
  "CLAUDE.md",
  "README.md"
];

/**
 * Parse GitHub URL, owner/repo, or owner--repo slug into { owner, repo }.
 */
export function parseRepoRef(input) {
  const clean = String(input || "").trim().replace(/\/+$/, "");
  if (!clean) throw new Error("Empty repository reference.");

  const urlMatch = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)(?:\.git)?/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2].replace(/\.git$/i, "") };
  }

  if (clean.includes("/") && !clean.includes(" ")) {
    const [owner, repo] = clean.split("/");
    if (owner && repo) return { owner, repo: repo.replace(/\.git$/i, "") };
  }

  if (clean.includes("--")) {
    const idx = clean.indexOf("--");
    const owner = clean.slice(0, idx);
    const repo = clean.slice(idx + 2);
    if (owner && repo) return { owner, repo };
  }

  throw new Error(`Invalid GitHub repository format: "${input}". Use owner/repo or https://github.com/owner/repo.`);
}

async function fetchRawFile(owner, repo, branch, path, fetchImpl) {
  const url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": "ai-radar-security-auditor/1.0" } });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > 200_000 ? text.slice(0, 200_000) : text;
  } catch {
    return null;
  }
}

/**
 * Fetch repository metadata and high-signal files from GitHub, then run auditArtifacts().
 */
export async function scanGitHubRepo(repoRef, { fetchImpl = fetch, githubToken = "" } = {}) {
  const { owner, repo } = parseRepoRef(repoRef);
  const headers = {
    "User-Agent": "ai-radar-security-auditor/1.0",
    "Accept": "application/vnd.github+json"
  };
  if (githubToken) headers["Authorization"] = `Bearer ${githubToken}`;

  let defaultBranch = "main";
  let stars = null;
  let description = "";
  let treePaths = [];

  try {
    const metaRes = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}`, { headers });
    if (metaRes.ok) {
      const meta = await metaRes.json();
      defaultBranch = meta.default_branch || "main";
      stars = meta.stargazers_count ?? null;
      description = meta.description || "";
    }
  } catch {
    // Fallback to raw main/master
  }

  try {
    const treeRes = await fetchImpl(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`,
      { headers }
    );
    if (treeRes.ok) {
      const treeData = await treeRes.json();
      if (Array.isArray(treeData.tree)) {
        treePaths = treeData.tree
          .filter((item) => item.type === "blob" && /\.(ts|tsx|js|mjs|cjs|py|json|md)$/i.test(item.path))
          .map((item) => item.path);
      }
    }
  } catch {
    // Proceed with priority list
  }

  const candidatePaths = new Set(PRIORITY_FILES);
  const sourceCandidates = treePaths
    .filter((p) => /^(src|lib|server|tools)?\/?[^/]+\.(ts|js|mjs|py)$/i.test(p) || /index\.(ts|js|mjs|py)$/i.test(p))
    .slice(0, 6);
  for (const p of sourceCandidates) candidatePaths.add(p);

  const fetches = Array.from(candidatePaths).map(async (path) => {
    let content = await fetchRawFile(owner, repo, defaultBranch, path, fetchImpl);
    if (content === null && defaultBranch === "main") {
      content = await fetchRawFile(owner, repo, "master", path, fetchImpl);
    }
    return content !== null ? { name: path, content } : null;
  });

  const artifacts = (await Promise.all(fetches)).filter(Boolean);
  if (artifacts.length === 0) {
    throw new Error(`Could not fetch any readable files from ${owner}/${repo}. Verify the repository is public.`);
  }

  const report = auditArtifacts(artifacts, {
    target: `${owner}/${repo}`,
    repo: `${owner}/${repo}`
  });

  return {
    repo: `${owner}/${repo}`,
    slug: `${owner}--${repo}`,
    defaultBranch,
    stars,
    description,
    report
  };
}
