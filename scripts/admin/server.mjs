#!/usr/bin/env node
/**
 * 运营后台 —— 本机跑，改数据、管提供商、手动触发抓取。
 *
 * 为什么不做进站点：整站是静态 Astro + Pages，没有后端也没有数据库。
 * 写操作放进来会引入 KV、鉴权、跨域、部署权限一堆东西，而实际只有一个人用。
 * 所以做成独立进程：读写同一个 data/ 目录，构建脚本直接吃这些文件，
 * 关掉后台页面立刻回到纯静态。
 *
 * 启动：node scripts/admin/server.mjs
 * 访问：http://127.0.0.1:8787/?token=<data/admin-token 内容>
 *
 * 安全边界：
 *   - 只监听 127.0.0.1，不对外网开口
 *   - 所有 /api/* 要求 Bearer token（首次启动自动生成到 data/admin-token）
 *   - data/providers.json 含 API Key，已加入 .gitignore，永不入库
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.ADMIN_PORT ?? 8787);
const HOST = '127.0.0.1';

/* ───────────────────────── 启动前准备 ───────────────────────── */

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

/** 首次启动生成 token */
function ensureToken() {
  const f = path.join(DATA, 'admin-token');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  const t = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(f, t, { mode: 0o600 });
  return t;
}

/** 极简 .env 读取（不引 dotenv）；只补未设置的键 */
function loadEnvLocal() {
  const f = path.join(ROOT, '.env.local');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, '');
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  }
}

const TOKEN = ensureToken();
loadEnvLocal();

/* ───────────────────────── 数据文件 ───────────────────────── */

const FILES = {
  models: path.join(DATA, 'models.json'),
  providers: path.join(DATA, 'providers.json'),
  sources: path.join(DATA, 'sources.json'),
  registry: path.join(DATA, 'registry.json'),
  state: path.join(DATA, 'state.json'),
  lab: path.join(DATA, 'lab.json'),
};

if (!fs.existsSync(FILES.providers)) {
  writeJson(FILES.providers, {
    schema: 1,
    // 四语摘要用：一个主提供商 + 可选备选
    llm: [
      {
        id: 'default',
        label: 'DeepSeek',
        base_url: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        api_key: '', // 留空则用环境变量 LLM_API_KEY
        enabled: true,
      },
    ],
  });
}

if (!fs.existsSync(FILES.sources)) {
  writeJson(FILES.sources, {
    schema: 1,
    // 抓取源。github: 用 topic 查询；huggingface: 按创建时间；自定义源二期接
    sources: [
      { id: 'gh-mcp', label: 'GitHub · topic:mcp-server', kind: 'github', query: 'topic:mcp-server', enabled: true },
      { id: 'gh-skill', label: 'GitHub · topic:agent-skill', kind: 'github', query: 'topic:agent-skill', enabled: true },
      { id: 'hf-new', label: 'HuggingFace · 最近 7 天新模型', kind: 'huggingface', days: 7, enabled: true },
    ],
  });
}

/* ───────────────────────── 任务执行 ───────────────────────── */

const TASKS = {
  radar: { label: '抓取 GitHub 项目（fetch→emit）', cmd: ['npm', 'run', 'radar'] },
  models: { label: '抓取 HuggingFace 模型', cmd: ['npm', 'run', 'radar:models'] },
  lab: { label: '重跑 README 实测', cmd: ['npm', 'run', 'radar:lab'] },
  build: { label: '构建静态站', cmd: ['npm', 'run', 'build'] },
  deploy: { label: '部署到 Cloudflare Pages', cmd: ['npx', 'wrangler', 'pages', 'deploy', 'dist', '--project-name=ai-radar', '--branch=main'] },
  validate: { label: '校验数据 + 自检', cmd: ['npm', 'run', 'validate'] },
};

const jobs = new Map(); // id -> { id, name, status, log[], startedAt, exitCode }
let currentJob = null; // 同一时间只跑一个，避免两个进程同时写 data/

function startJob(name) {
  if (!TASKS[name]) throw new Error(`未知任务：${name}`);
  if (currentJob && currentJob.status === 'running') {
    throw new Error(`已有任务在跑：${currentJob.name}`);
  }

  const id = crypto.randomBytes(6).toString('hex');
  const job = { id, name, label: TASKS[name].label, status: 'running', log: [], startedAt: new Date().toISOString(), exitCode: null };
  jobs.set(id, job);
  currentJob = job;

  const [cmd, ...args] = TASKS[name].cmd;
  const child = spawn(cmd, args, {
    cwd: ROOT,
    shell: process.platform === 'win32', // Windows 上 npm 是 .cmd，必须走 shell
    env: { ...process.env, FORCE_COLOR: '0' },
  });

  const push = (chunk, stream) => {
    const text = chunk.toString('utf8');
    // 日志上限：避免长任务把内存吃光
    if (job.log.length > 4000) job.log.shift();
    job.log.push({ t: new Date().toISOString(), stream, text });
  };

  child.stdout.on('data', (c) => push(c, 'out'));
  child.stderr.on('data', (c) => push(c, 'err'));

  child.on('close', (code) => {
    job.status = code === 0 ? 'done' : 'failed';
    job.exitCode = code;
    job.endedAt = new Date().toISOString();
    currentJob = null;
  });

  child.on('error', (e) => {
    job.status = 'failed';
    job.log.push({ t: new Date().toISOString(), stream: 'err', text: String(e.message || e) });
    currentJob = null;
  });

  return job;
}

/* ───────────────────────── 业务操作 ───────────────────────── */

function state() {
  const models = readJson(FILES.models, { counts: { total: 0 }, models: [], enabled: false });
  const registry = readJson(FILES.registry, { counts: { total: 0 } });
  const providers = readJson(FILES.providers, { llm: [] });
  const sources = readJson(FILES.sources, { sources: [] });
  const lab = readJson(FILES.lab, null);
  const stateFile = readJson(FILES.state, {});

  return {
    counts: {
      projects: registry.counts?.total ?? 0,
      tier_a: registry.counts?.tier_a ?? 0,
      tier_b: registry.counts?.tier_b ?? 0,
      models: models.counts?.total ?? 0,
      models_enabled: Boolean(models.enabled),
    },
    lab: lab ? { generated_at: lab.generated_at, summary: lab.summary } : null,
    last_run: stateFile.last_run ?? null,
    env: {
      github_token: Boolean(process.env.GITHUB_TOKEN || process.env.GH_TOKEN),
      llm_key: Boolean(process.env.LLM_API_KEY || providers.llm?.some((p) => p.api_key)),
      llm_base: process.env.LLM_BASE_URL || providers.llm?.[0]?.base_url || '',
    },
    providers: providers.llm ?? [],
    sources: sources.sources ?? [],
    models: models.models ?? [],
    jobs: [...jobs.values()].slice(-10).map((j) => ({ id: j.id, name: j.name, label: j.label, status: j.status, startedAt: j.startedAt, exitCode: j.exitCode })),
    running: currentJob ? { id: currentJob.id, name: currentJob.name } : null,
    tasks: Object.entries(TASKS).map(([k, v]) => ({ id: k, label: v.label })),
  };
}

/** 手动加模型：直接写进 models.json，并自动置 enabled */
function addModel(input) {
  const file = readJson(FILES.models, { schema: 1, channel: 'huggingface', models: [], counts: { total: 0 }, enabled: false });
  const id = String(input.id ?? '').trim();
  if (!id) throw new Error('模型 id 不能为空（形如 Qwen/Qwen2.5-7B-Instruct）');
  if (file.models.some((m) => m.id === id)) throw new Error(`已存在：${id}`);

  const slug = id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const params = input.params ? Number(input.params) : null;
  const quant = input.quantization || null;

  // 显存估算与 scripts/radar/hf.mjs 同一口径：未标量化按 BF16 算
  const BYTES = { GGUF: 0.55, 'AWQ 4-bit': 0.53, GPTQ: 0.55, EXL2: 0.55, MLX: 0.55, bitsandbytes: 0.55, INT4: 0.5, INT8: 1.0, FP16: 2.0, BF16: 2.0 };
  let vram = null;
  if (params && Number.isFinite(params)) {
    const bytes = BYTES[quant] ?? 2.0;
    const weights = (params * bytes) / 1024 ** 3;
    const kv = Math.min(weights * 0.15, 8);
    vram = {
      weights_gb: Math.round(weights * 10) / 10,
      kv_cache_gb: Math.round(kv * 10) / 10,
      min_vram_gb: Math.round((weights + kv) * 10) / 10,
      context_tokens: 8192,
      basis: quant ? 'declared-quant' : 'assumed-bf16',
    };
  }

  const human = (n) => (n >= 1e12 ? `${Math.round(n / 1e11) / 10}T` : n >= 1e9 ? `${Math.round(n / 1e8) / 10}B` : n >= 1e6 ? `${Math.round(n / 1e5) / 10}M` : String(n));

  file.models.unshift({
    id,
    slug,
    author: input.author || id.split('/')[0],
    created_at: input.created_at || new Date().toISOString(),
    last_modified: null,
    downloads: Number(input.downloads) || 0,
    likes: Number(input.likes) || 0,
    pipeline_tag: input.pipeline_tag || null,
    library_name: input.library_name || null,
    license: input.license || null,
    gated: Boolean(input.gated),
    tags: String(input.tags ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    params,
    params_human: params ? human(params) : null,
    quantization: quant,
    vram,
  });

  file.counts = { total: file.models.length };
  file.enabled = file.models.length > 0;
  file.generated_at = new Date().toISOString();
  writeJson(FILES.models, file);
  return file;
}

function removeModel(slug) {
  const file = readJson(FILES.models, { models: [], counts: { total: 0 }, enabled: false });
  file.models = file.models.filter((m) => m.slug !== slug);
  file.counts = { total: file.models.length };
  file.enabled = file.models.length > 0;
  writeJson(FILES.models, file);
  return file;
}

function upsertProvider(input) {
  const file = readJson(FILES.providers, { schema: 1, llm: [] });
  const id = String(input.id ?? '').trim() || crypto.randomBytes(4).toString('hex');
  const entry = {
    id,
    label: String(input.label ?? '').trim() || id,
    base_url: String(input.base_url ?? '').trim(),
    model: String(input.model ?? '').trim(),
    api_key: String(input.api_key ?? '').trim(),
    enabled: input.enabled !== false,
  };
  const i = file.llm.findIndex((p) => p.id === id);
  if (i >= 0) file.llm[i] = entry;
  else file.llm.push(entry);
  writeJson(FILES.providers, file);
  return file;
}

function removeProvider(id) {
  const file = readJson(FILES.providers, { schema: 1, llm: [] });
  file.llm = file.llm.filter((p) => p.id !== id);
  writeJson(FILES.providers, file);
  return file;
}

function upsertSource(input) {
  const file = readJson(FILES.sources, { schema: 1, sources: [] });
  const id = String(input.id ?? '').trim() || crypto.randomBytes(4).toString('hex');
  const entry = {
    id,
    label: String(input.label ?? '').trim() || id,
    kind: String(input.kind ?? 'github').trim(),
    query: input.query ? String(input.query).trim() : undefined,
    days: input.days ? Number(input.days) : undefined,
    // window/projectKind 直接决定 fetch.mjs 生成什么查询，必须落盘
    window: input.window ? String(input.window) : undefined,
    projectKind: input.projectKind ? String(input.projectKind) : undefined,
    enabled: input.enabled !== false,
  };
  const i = file.sources.findIndex((s) => s.id === id);
  if (i >= 0) file.sources[i] = entry;
  else file.sources.push(entry);
  writeJson(FILES.sources, file);
  return file;
}

function removeSource(id) {
  const file = readJson(FILES.sources, { schema: 1, sources: [] });
  file.sources = file.sources.filter((s) => s.id !== id);
  writeJson(FILES.sources, file);
  return file;
}

/* ───────────────────────── HTTP ───────────────────────── */

const UI_FILE = path.join(ROOT, 'scripts', 'admin', 'ui.html');

function json(res, code, body) {
  const payload = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 256 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      raw += c;
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function authorized(req, url) {
  const header = req.headers.authorization ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  const query = url.searchParams.get('token') ?? '';
  const given = bearer || query;
  if (!given) return false;
  // 定长比较，避免逐字节计时泄漏
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);

  // 静态界面
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    if (!authorized(req, url)) {
      res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#0f1115;color:#e8eaed;padding:40px">
        <h1>需要 token</h1>
        <p>在地址后面加 <code>?token=&lt;data/admin-token 的内容&gt;</code></p>
        <pre style="background:#161a20;padding:12px;border-radius:8px">data/admin-token</pre></body>`);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(UI_FILE));
    return;
  }

  if (!url.pathname.startsWith('/api/')) {
    json(res, 404, { error: 'not found' });
    return;
  }

  if (!authorized(req, url)) {
    json(res, 401, { error: 'unauthorized' });
    return;
  }

  try {
    // GET
    if (req.method === 'GET' && url.pathname === '/api/state') {
      json(res, 200, state());
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/job/')) {
      const id = url.pathname.slice('/api/job/'.length);
      const job = jobs.get(id);
      if (!job) return json(res, 404, { error: 'job not found' });
      json(res, 200, { ...job, log: job.log.slice(-800) });
      return;
    }

    // POST
    if (req.method === 'POST') {
      const body = await readBody(req);

      if (url.pathname === '/api/models') {
        json(res, 200, { ok: true, models: addModel(body).models });
        return;
      }
      if (url.pathname === '/api/models/delete') {
        json(res, 200, { ok: true, models: removeModel(String(body.slug)).models });
        return;
      }
      if (url.pathname === '/api/providers') {
        json(res, 200, { ok: true, providers: upsertProvider(body).llm });
        return;
      }
      if (url.pathname === '/api/providers/delete') {
        json(res, 200, { ok: true, providers: removeProvider(String(body.id)).llm });
        return;
      }
      if (url.pathname === '/api/sources') {
        json(res, 200, { ok: true, sources: upsertSource(body).sources });
        return;
      }
      if (url.pathname === '/api/sources/delete') {
        json(res, 200, { ok: true, sources: removeSource(String(body.id)).sources });
        return;
      }
      if (url.pathname === '/api/task') {
        const job = startJob(String(body.name));
        json(res, 200, { ok: true, job: { id: job.id, name: job.name } });
        return;
      }
    }

    json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, 400, { error: String(e.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  const tokenHint = process.env.ADMIN_QUIET ? '' : `\n  → http://${HOST}:${PORT}/?token=${TOKEN}\n`;
  console.log(`AI 雷达后台已启动${tokenHint}`);
  console.log(`  数据目录 ${DATA}`);
  console.log(`  GitHub token: ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN ? '已设置' : '未设置（抓取会被限速）'}`);
  console.log(`  LLM key: ${process.env.LLM_API_KEY ? '已设置' : '未设置（四语摘要会降级）'}`);
});
