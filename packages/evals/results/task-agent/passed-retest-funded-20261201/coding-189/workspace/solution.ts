function reverseRange(nums: number[], start: number, end: number): void {
  let left = start;
  let right = end;
  while (left < right) {
    const tmp = nums[left];
    nums[left] = nums[right];
    nums[right] = tmp;
    left += 1;
    right -= 1;
  }
}

/**
 * 将数组向右轮转 k 个位置（原地三次翻转，空间复杂度 O(1)）。
 * 评测接口适配：input = { nums: number[], k: number }，返回轮转后的数组。
 */
export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { nums?: unknown; k?: unknown };
  const source = Array.isArray(data.nums) ? (data.nums as number[]) : [];
  const nums = source.slice();
  const n = nums.length;
  if (n <= 1) return nums;

  const rawK = typeof data.k === 'number' && Number.isFinite(data.k) ? Math.trunc(data.k) : 0;
  const k = ((rawK % n) + n) % n;
  if (k === 0) return nums;

  reverseRange(nums, 0, n - 1);
  reverseRange(nums, 0, k - 1);
  reverseRange(nums, k, n - 1);

  return nums;
}
