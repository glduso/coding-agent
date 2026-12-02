export function solve(input: unknown): unknown {
  const nums = (input as { nums?: number[] } | null | undefined)?.nums;
  if (!Array.isArray(nums) || nums.length === 0) {
    throw new Error('solve expects a non-empty nums array');
  }
  let best = nums[0] as number;
  let current = best;
  for (let i = 1; i < nums.length; i++) {
    const value = nums[i] as number;
    current = current > 0 ? current + value : value;
    if (current > best) best = current;
  }
  return best;
}
