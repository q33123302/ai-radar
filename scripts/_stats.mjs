import fs from 'node:fs';

const r = JSON.parse(fs.readFileSync('data/registry.json', 'utf8'));
const p = r.projects;

const count = (fn) => p.filter(fn).length;

console.log('项目总数:', p.length);
console.log('含 codex 标签:', count((x) => (x.clients || []).includes('codex')));
console.log('含 cli 标签:', count((x) => (x.clients || []).includes('cli')));
console.log('含 claude-desktop:', count((x) => (x.clients || []).includes('claude-desktop')));
console.log('含 cursor:', count((x) => (x.clients || []).includes('cursor')));
console.log('含 vscode:', count((x) => (x.clients || []).includes('vscode')));
console.log('有 configs:', count((x) => (x.install?.configs || []).length > 0));
console.log('有 commands:', count((x) => (x.install?.commands || []).length > 0));
console.log('无任何配置:', count((x) => (x.install?.configs || []).length === 0 && (x.install?.commands || []).length === 0));

const tr = {};
for (const x of p) {
  const k = (x.transport || []).join('+') || 'none';
  tr[k] = (tr[k] || 0) + 1;
}
console.log('transport 分布:', JSON.stringify(tr));

const cats = {};
for (const x of p) cats[x.category] = (cats[x.category] || 0) + 1;
console.log('分类分布:', JSON.stringify(cats));

console.log('\n示例 clients:', p.slice(0, 3).map((x) => ({ n: x.repo.full_name, c: x.clients, t: x.transport })));
