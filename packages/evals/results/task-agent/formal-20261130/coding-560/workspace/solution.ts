export function solve(input: unknown): unknown {
  const { nums, k } = input as { nums: number[]; k: number };
  // Prefix-sum counts: how many times each running sum has been seen.
  const seen = new Map<number, number>();
  seen.set(0, 1);
  let prefix = 0;
  let count = 0;
  for (const value of nums) {
    prefix += value;
    // Any earlier prefix equal to (prefix - k) starts a subarray summing to k.
    count += seen.get(prefix - k) ?? 0;
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}
