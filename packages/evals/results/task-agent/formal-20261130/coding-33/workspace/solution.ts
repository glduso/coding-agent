/**
 * Search in Rotated Sorted Array.
 *
 * `nums` is a rotation of a strictly ascending array. Return the index of
 * `target`, or -1 when absent. Runs in O(log n) time.
 */
export function solve(input: unknown): unknown {
  const { nums, target } = (input ?? {}) as { nums?: unknown; target?: unknown };
  const list = Array.isArray(nums) ? (nums as number[]) : [];
  const value = Number(target);

  let lo = 0;
  let hi = list.length - 1;

  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (list[mid] === value) return mid;

    if (list[lo] <= list[mid]) {
      // Left half [lo, mid] is sorted.
      if (list[lo] <= value && value < list[mid]) hi = mid - 1;
      else lo = mid + 1;
    } else {
      // Right half [mid, hi] is sorted.
      if (list[mid] < value && value <= list[hi]) lo = mid + 1;
      else hi = mid - 1;
    }
  }

  return -1;
}
