/**
 * 搜索旋转排序数组（LeetCode 33）。
 * nums 为严格递增数组在未知下标向左旋转后的结果，要求 O(log n)。
 * 思路：迭代二分。每步判断 nums[mid] 所在的哪一侧区间是有序的，
 * 再用 target 是否落在该有序区间内决定收缩方向，保证区间每次减半。
 */
export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) return -1;
  const { nums, target } = input as { nums?: unknown; target?: unknown };
  if (!Array.isArray(nums) || typeof target !== 'number') return -1;

  const arr = nums as number[];
  let left = 0;
  let right = arr.length - 1;

  while (left <= right) {
    const mid = left + ((right - left) >> 1);
    const value = arr[mid];

    if (value === target) return mid;

    if (value <= arr[right]) {
      // 右半段 [mid, right] 有序
      if (value < target && target <= arr[right]) {
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    } else {
      // 左半段 [left, mid] 有序
      if (arr[left] <= target && target < value) {
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }
  }

  return -1;
}
