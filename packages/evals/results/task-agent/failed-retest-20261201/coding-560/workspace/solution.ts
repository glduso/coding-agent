/**
 * 和为 K 的子数组（LeetCode 560）
 *
 * 统计数组 nums 中和恰好为 k 的非空连续子数组个数。
 * 元素可为负数，k 也可为 0（或负数）。
 *
 * 思路：前缀和 + 哈希表
 * - 令 prefix[i] = nums[0] + ... + nums[i-1]（prefix[0] = 0）
 * - 子数组 nums[j..i-1] 的和 = prefix[i] - prefix[j]
 * - 若 prefix[i] - prefix[j] === k，即 prefix[j] === prefix[i] - k，
 *   则以 i 结尾、和为 k 的子数组个数等于前缀和 prefix[i] - k 此前出现的次数
 * - 用 Map 统计每个前缀和出现的次数，注意初始化 Map{0: 1} 以覆盖从下标 0 起始的子数组
 *
 * 时间复杂度 O(n)，空间复杂度 O(n)。
 */

export interface SubarraySumInput {
  nums: number[];
  k: number;
}

export function solve(input: unknown): unknown {
  const { nums, k } = (input ?? {}) as Partial<SubarraySumInput>;

  if (!Array.isArray(nums)) {
    throw new TypeError('input.nums must be an array of numbers');
  }
  if (typeof k !== 'number' || Number.isNaN(k)) {
    throw new TypeError('input.k must be a number');
  }

  const prefixCount = new Map<number, number>();
  prefixCount.set(0, 1);

  let sum = 0;
  let count = 0;

  for (let i = 0; i < nums.length; i++) {
    sum += nums[i] as number;
    const target = sum - k;
    const seen = prefixCount.get(target);
    if (seen !== undefined) {
      count += seen;
    }
    prefixCount.set(sum, (prefixCount.get(sum) ?? 0) + 1);
  }

  return count;
}

export default solve;
