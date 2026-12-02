export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { nums?: number[] };
  const nums = data.nums ?? [];
  if (!Array.isArray(nums) || nums.length === 0) return 0;

  const set = new Set<number>(nums);
  let best = 0;

  for (const value of set) {
    // 只从序列起点开始扩展：前一个数不存在时才是起点
    if (set.has(value - 1)) continue;

    let current = value;
    let length = 1;
    while (set.has(current + 1)) {
      current += 1;
      length += 1;
    }
    if (length > best) best = length;
  }

  return best;
}
