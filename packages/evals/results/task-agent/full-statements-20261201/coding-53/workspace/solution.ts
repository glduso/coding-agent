/**
 * Maximum Subarray (LeetCode 53).
 *
 * Adapter entry point: solve({ nums }) -> max sum of a nonempty contiguous subarray.
 * Uses Kadane's algorithm: O(n) time, O(1) extra space.
 */
export function solve(input: unknown): unknown {
  const { nums } = input as { nums: number[] };
  if (!Array.isArray(nums) || nums.length === 0) {
    throw new Error('nums must be a nonempty array of numbers');
  }

  let current = nums[0];
  let best = nums[0];

  for (let i = 1; i < nums.length; i++) {
    const x = nums[i];
    // Either extend the running subarray or start a new one at x.
    current = Math.max(x, current + x);
    // Track the best sum seen so far (nonempty subarray guaranteed).
    if (current > best) best = current;
  }

  return best;
}

/** Reference toward the official template signature. */
export function maxSubArray(nums: number[]): number {
  return solve({ nums }) as number;
}
