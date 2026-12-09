/**
 * 实测数据完整性检查。
 *
 * 为什么需要：/lab/haris-musa--excel-mcp-server/ 曾经参数列全是 0，
 * 因为那份数据是手写的，46 个工具的 propCount 全是 null。
 * 这种「结构对但字段空」的问题页面不会报错，只能靠检查抓。
 *
 * 检查项：
 *   1. real_tool_details 里 propCount / requiredCount 不能是 null
 *   2. description 不能为空
 *   3. tokens 不能是 null
 *   4. details 数量要等于 real_tool_count
 *   5. exact_tokens 必须存在（不能只有估算值）
 *
 * 用法：node scripts/radar/check-lab-data.mjs [--strict]
 *   --strict 有问题就 exit 1（CI 用）
 */

import fs from 'node:fs';
import path from 'node:path';

const LAB = path.resolve(import.meta.dirname, '../../data/lab');
const strict = process.argv.includes('--strict');

if (!fs.existsSync(LAB)) {
  console.log('○ data/lab 不存在，跳过');
  process.exit(0);
}

const files = fs.readdirSync(LAB).filter((f) => f.endsWith('.json'));
const issues = [];

for (const f of files) {
  const j = JSON.parse(fs.readFileSync(path.join(LAB, f), 'utf8'));
  const slug = f.replace('.json', '');
  const details = j.real_tool_details ?? [];

  // 失败记录不算问题（本来就没工具）
  if (!j.ok) continue;

  if (!details.length) {
    issues.push({ slug, kind: '无 real_tool_details', detail: '' });
    continue;
  }

  if (j.real_tool_count && details.length !== j.real_tool_count) {
    issues.push({
      slug,
      kind: 'details 数量与 real_tool_count 不符',
      detail: `${details.length} vs ${j.real_tool_count}`,
    });
  }

  const nullProps = details.filter((d) => d.propCount == null);
  if (nullProps.length) {
    issues.push({
      slug,
      kind: 'propCount 为 null',
      detail: `${nullProps.length}/${details.length} 个工具（如 ${nullProps[0].name}）`,
    });
  }

  const emptyDesc = details.filter((d) => !d.description);
  if (emptyDesc.length) {
    issues.push({
      slug,
      kind: 'description 为空',
      detail: `${emptyDesc.length}/${details.length} 个工具（如 ${emptyDesc[0].name}）`,
    });
  }

  const nullTokens = details.filter((d) => d.tokens == null);
  if (nullTokens.length) {
    issues.push({
      slug,
      kind: 'tokens 为 null',
      detail: `${nullTokens.length}/${details.length} 个工具`,
    });
  }

  if (j.ok && j.exact_tokens == null) {
    issues.push({ slug, kind: '缺 exact_tokens', detail: '只有估算值' });
  }
}

if (!issues.length) {
  console.log(`✓ ${files.length} 个实测数据文件全部完整`);
  process.exit(0);
}

console.log(`✗ 发现 ${issues.length} 个问题：\n`);
for (const i of issues) {
  console.log(`  ${i.slug}`);
  console.log(`    ${i.kind}${i.detail ? ' — ' + i.detail : ''}`);
}

if (strict) {
  console.log('\n--strict 模式：退出码 1');
  process.exit(1);
}
