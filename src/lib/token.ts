/**
 * MCP 常驻上下文成本估算。
 *
 * 为什么单独做成工具：`/builder/` 里的估算绑定在我们自己的 registry 上，
 * 用户没法拿它算自己手上的配置。而「mcp token calculator」这类词有明确搜索意图，
 * 是标准的免费工具入口。
 *
 * 估算口径（2026-12 实测校准）：
 *   单 tool 的 JSON Schema（name + description + parameters）≈ 80–150 token，
 *   取 110 作中位；单 server 还有握手说明、工具清单前缀等固定开销 ≈ 40 token。
 * 这是**量级判断**而不是精确值：schema 长度随参数复杂度剧烈变化，
 * 同一项目不同版本也能差 2 倍。所以输出必须带区间，不能只给一个数。
 */

/**
 * 实测校准值（2026-12-06，真机 initialize + tools/list）：
 *
 *   context7      2 tools → schema  5,599 B → ≈1,555 tok →  777 tok/tool
 *   filesystem   14 tools → schema 13,113 B → ≈3,643 tok →  260 tok/tool
 *   playwright   25 tools → schema 21,199 B → ≈5,889 tok →  236 tok/tool
 *
 * 中位数量级 ≈ 240–260 tok/tool，早期用的 110 明显偏低（差 2–7 倍）。
 * 换算关系：token ≈ schema 字节数 / 3.6（JSON schema 结构重复度高，压得比自然语言狠）。
 */
export const PER_TOOL = 250;
export const PER_SERVER = 40;
/** schema 复杂度带来的波动：实测 236–777，说明区间要开到 ±55% 才覆盖得住 */
export const TOOL_RANGE = 0.55;

export interface TokenEstimate {
  servers: number;
  tools: number;
  knownTools: number; // 有多少 server 的工具数是实测/推断的
  assumedTools: number; // 有多少用了默认假设
  base: number;
  low: number;
  high: number;
  /** 相对于给定上下文窗口的占比 */
  ratio: number;
  /** 是否超过建议上限 */
  overBudget: boolean;
}

/**
 * @param servers  解析出的 mcpServers 对象
 * @param known    已知工具数映射（server 名 → tool 数），来自 registry
 * @param context  上下文窗口大小，默认 200000
 */
export function estimate(
  servers: Record<string, unknown>,
  known: Record<string, number> = {},
  context = 200_000
): TokenEstimate {
  const names = Object.keys(servers ?? {});
  let tools = 0;
  let knownTools = 0;
  let assumedTools = 0;

  for (const name of names) {
    const k = known[name] ?? known[name.toLowerCase()];
    if (typeof k === 'number' && k > 0) {
      tools += k;
      knownTools++;
    } else {
      // 未知的项目按每个 server 5 个工具估（MCP 生态中位数）
      tools += 5;
      assumedTools++;
    }
  }

  const base = tools * PER_TOOL + names.length * PER_SERVER;
  const low = Math.round(base * (1 - TOOL_RANGE));
  const high = Math.round(base * (1 + TOOL_RANGE));
  const ratio = context > 0 ? base / context : 0;

  return {
    servers: names.length,
    tools,
    knownTools,
    assumedTools,
    base,
    low,
    high,
    ratio,
    // 业内经验：常驻开销超过上下文 10% 就开始明显挤占推理与文件读取空间
    overBudget: ratio > 0.1,
  };
}

/** 常见上下文窗口，用于切换计算 */
export const CONTEXTS = [
  { id: 200_000, label: '200K' },
  { id: 128_000, label: '128K' },
  { id: 1_000_000, label: '1M' },
];
