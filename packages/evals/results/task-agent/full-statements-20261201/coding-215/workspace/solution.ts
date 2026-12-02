/**
 * Kth Largest Element in an Array
 *
 * Returns the kth largest element (counting duplicates) of `nums`.
 *
 * Strategy: randomized three-way (Dutch national flag) quickselect.
 *  - Partition the working range into [ > pivot | == pivot | < pivot ].
 *  - If k falls inside the equal block, the pivot is the answer.
 *  - Otherwise recurse into the single range that must contain k.
 *
 * Because only one side is followed and the pivot splits the equal block,
 * expected time is O(n) (worst case O(n^2) is vanishingly unlikely thanks to
 * random pivot selection). Handles duplicates and negative values directly.
 */

type SolveInput = { nums: number[]; k: number };

function toArray(value: unknown): number[] {
  if (!Array.isArray(value)) {
    throw new TypeError('nums must be an array of numbers');
  }
  const out = new Array<number>(value.length);
  for (let i = 0; i < value.length; i++) {
    const v = value[i];
    if (typeof v !== 'number' || Number.isNaN(v)) {
      throw new TypeError('nums must contain only numeric values');
    }
    out[i] = v;
  }
  return out;
}

/**
 * Partition arr[left..right] (inclusive) around a random pivot using a
 * three-way split, returning the [ltIndex, gtIndex] bounds of the block that
 * equals the pivot (all indices inside are equal to the pivot value).
 * Left region is greater than pivot, right region is less than pivot, so the
 * order is descending: arr[left..lt-1] > pivot > arr[gt+1..right].
 */
function partition3(arr: number[], left: number, right: number): [number, number] {
  const pivotIndex = left + Math.floor(Math.random() * (right - left + 1));
  const pivot = arr[pivotIndex];

  let lt = left; // arr[left..lt-1] > pivot
  let i = left; // scanning pointer
  let gt = right; // arr[gt+1..right] < pivot

  while (i <= gt) {
    const v = arr[i];
    if (v > pivot) {
      const t = arr[lt];
      arr[lt] = v;
      arr[i] = t;
      lt++;
      i++;
    } else if (v < pivot) {
      const t = arr[gt];
      arr[gt] = v;
      arr[i] = t;
      gt--;
      // do not advance i: the swapped-in element still needs inspection
    } else {
      i++;
    }
  }

  return [lt, gt];
}

export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('input must be an object of the form { nums, k }');
  }

  const { nums, k } = input as SolveInput;
  const arr = toArray(nums);

  if (typeof k !== 'number' || !Number.isInteger(k)) {
    throw new TypeError('k must be an integer');
  }
  if (k < 1 || k > arr.length) {
    throw new RangeError('k must satisfy 1 <= k <= nums.length');
  }

  // Convert kth largest into a zero-based descending-order target index.
  const target = k - 1;

  let left = 0;
  let right = arr.length - 1;

  while (left <= right) {
    const [lt, gt] = partition3(arr, left, right);

    if (target < lt) {
      // Answer is strictly larger than the pivot block; search the left side.
      right = lt - 1;
    } else if (target > gt) {
      // Answer is strictly smaller than the pivot block; search the right side.
      left = gt + 1;
    } else {
      // target falls inside the equal-pivot block; its value is the answer.
      return arr[lt];
    }
  }

  // Unreachable for valid inputs because the target is always within range.
  throw new Error('Unreachable: quickselect failed to locate kth largest');
}
