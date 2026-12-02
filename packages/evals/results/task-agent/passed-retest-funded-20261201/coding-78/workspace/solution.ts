/**
 * 子集（幂集）
 * 输入 { nums: number[] }，元素互不相同，返回所有子集（含空集），顺序不限。
 * 采用位掩码枚举：共 2^n 种组合，不会产生重复子集。
 */
export function solve(input: unknown): unknown {
  const data = input as { nums?: number[] } | null | undefined;
  const nums = Array.isArray(data?.nums) ? (data!.nums as number[]) : [];
  const n = nums.length;
  const result: number[][] = [];
  const total = 1 << n;
  for (let mask = 0; mask < total; mask++) {
    const subset: number[] = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) subset.push(nums[i]);
    }
    result.push(subset);
  }
  return result;
}
