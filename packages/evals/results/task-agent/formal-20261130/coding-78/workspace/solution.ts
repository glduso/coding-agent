export function solve(input: unknown): unknown {
  const nums: number[] = Array.isArray((input as { nums?: unknown })?.nums)
    ? ((input as { nums: number[] }).nums as number[])
    : [];
  const total = 1 << nums.length;
  const result: number[][] = [];
  for (let mask = 0; mask < total; mask++) {
    const subset: number[] = [];
    for (let i = 0; i < nums.length; i++) {
      if (mask & (1 << i)) subset.push(nums[i]);
    }
    result.push(subset);
  }
  return result;
}
