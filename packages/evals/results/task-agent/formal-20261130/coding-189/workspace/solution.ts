export function solve(input: unknown): unknown {
  const { nums, k } = input as { nums: number[]; k: number };
  const n = nums.length;
  const shift = ((k % n) + n) % n;
  if (shift === 0) return nums.slice();
  return nums.slice(n - shift).concat(nums.slice(0, n - shift));
}
