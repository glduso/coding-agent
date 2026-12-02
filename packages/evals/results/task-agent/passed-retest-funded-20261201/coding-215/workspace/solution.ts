/**
 * 数组中的第 K 个最大元素
 * 期望 O(n)：迭代式 quickselect（三数取中 + Hoare 分区），重复值逐个计数。
 */
export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('input must be an object with {nums, k}');
  }
  const { nums, k } = input as { nums?: unknown; k?: unknown };
  if (!Array.isArray(nums)) {
    throw new TypeError('nums must be an array of numbers');
  }
  const n = nums.length;
  if (n === 0) {
    throw new RangeError('nums must not be empty');
  }
  if (typeof k !== 'number' || !Number.isInteger(k) || k < 1 || k > n) {
    throw new RangeError('k must be an integer in [1, nums.length]');
  }
  for (let i = 0; i < n; i++) {
    const v = nums[i];
    if (typeof v !== 'number' || Number.isNaN(v)) {
      throw new TypeError('nums must contain only numbers');
    }
  }

  // 升序 sorted[n - k] 即第 k 大
  const target = n - k;
  const a: number[] = (nums as number[]).slice();

  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    // 三数取中作为 pivot，尽量规避最坏情况
    const mid = (lo + hi) >>> 1;
    let pivot = a[mid]!;
    const left = a[lo]!;
    const right = a[hi]!;
    if (left > right) {
      if (pivot < right) pivot = right;
      else if (pivot > left) pivot = left;
    } else {
      if (pivot < left) pivot = left;
      else if (pivot > right) pivot = right;
    }

    // Hoare 分区
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i]! < pivot) i++;
      while (a[j]! > pivot) j--;
      if (i <= j) {
        const tmp = a[i]!;
        a[i] = a[j]!;
        a[j] = tmp;
        i++;
        j--;
      }
    }

    // 分区后 [lo, j] <= pivot <= [i, hi]
    if (target <= j) {
      hi = j;
    } else if (target >= i) {
      lo = i;
    } else {
      // target 落在 pivot 值区间内（含重复值），直接取该值
      return a[target];
    }
  }

  return a[target];
}
