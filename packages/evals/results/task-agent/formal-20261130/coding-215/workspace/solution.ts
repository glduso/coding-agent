interface KthLargestInput {
  nums: number[];
  k: number;
}

/**
 * Returns the k-th largest element in `nums` (duplicates count as separate
 * elements). Uses quickselect (Hoare partition) for O(n) average time and
 * O(1) extra space in the iterative form.
 */
export function solve(input: unknown): unknown {
  const { nums, k } = input as KthLargestInput;
  if (!Array.isArray(nums) || typeof k !== 'number' || !Number.isInteger(k)) {
    throw new Error('solve expects { nums: number[], k: number }');
  }
  if (k < 1 || k > nums.length) {
    throw new Error('k must satisfy 1 <= k <= nums.length');
  }

  const arr = nums.slice();
  const target = arr.length - k; // index of k-th largest in ascending order
  let left = 0;
  let right = arr.length - 1;

  while (left < right) {
    const pivotIndex = partition(arr, left, right);
    if (pivotIndex === target) {
      break;
    }
    if (pivotIndex < target) {
      left = pivotIndex + 1;
    } else {
      right = pivotIndex - 1;
    }
  }

  return arr[target];
}

function partition(arr: number[], left: number, right: number): number {
  // Median-of-three pivot selection to avoid worst-case behaviour.
  const mid = left + ((right - left) >> 1);
  if (arr[mid] < arr[left]) swap(arr, mid, left);
  if (arr[right] < arr[left]) swap(arr, right, left);
  if (arr[right] < arr[mid]) swap(arr, right, mid);
  const pivot = arr[mid];
  swap(arr, mid, right);

  let store = left;
  for (let i = left; i < right; i++) {
    if (arr[i] < pivot) {
      swap(arr, store, i);
      store++;
    }
  }
  swap(arr, store, right);
  return store;
}

function swap(arr: number[], i: number, j: number): void {
  const tmp = arr[i];
  arr[i] = arr[j];
  arr[j] = tmp;
}
