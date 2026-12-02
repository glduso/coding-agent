/**
 * Rotate Array (https://leetcode.cn/problems/rotate-array/)
 *
 * Right-rotate `nums` by `k` positions and return the resulting array.
 * In-place triple-reversal, O(1) extra space, O(n) time.
 */
function reverseRange(arr: number[], start: number, end: number): void {
  while (start < end) {
    const tmp = arr[start];
    arr[start] = arr[end];
    arr[end] = tmp;
    start++;
    end--;
  }
}

export function rotate(nums: number[], k: number): void {
  const n = nums.length;
  if (n === 0) return;
  const shift = ((k % n) + n) % n;
  if (shift === 0) return;
  reverseRange(nums, 0, n - 1);
  reverseRange(nums, 0, shift - 1);
  reverseRange(nums, shift, n - 1);
}

export function solve(input: unknown): unknown {
  const { nums, k } = (input ?? {}) as { nums?: unknown; k?: unknown };
  if (!Array.isArray(nums)) {
    throw new TypeError('input.nums must be an array');
  }
  const shift = typeof k === 'number' && Number.isFinite(k) ? Math.trunc(k) : 0;
  const result = nums.slice() as number[];
  rotate(result, shift);
  return result;
}
