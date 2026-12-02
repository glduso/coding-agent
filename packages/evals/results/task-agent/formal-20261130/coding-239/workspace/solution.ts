/**
 * Sliding Window Maximum.
 *
 * Returns the maximum value of every contiguous window of size `k` in `nums`,
 * computed in O(n) with a monotonic deque of indices.
 */
export function solve(input: unknown): unknown {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('Expected input of shape { nums: number[]; k: number }');
  }

  const { nums, k } = input as { nums?: unknown; k?: unknown };

  if (!Array.isArray(nums)) {
    throw new TypeError('input.nums must be an array of numbers');
  }
  if (typeof k !== 'number' || !Number.isInteger(k)) {
    throw new TypeError('input.k must be an integer');
  }
  if (k < 1 || k > nums.length) {
    throw new RangeError('input.k must satisfy 1 <= k <= nums.length');
  }

  const values = nums as number[];

  // A single full-width window is just the overall maximum.
  if (k === values.length) {
    let max = values[0];
    for (let i = 1; i < values.length; i++) {
      if (values[i] > max) max = values[i];
    }
    return [max];
  }

  const result: number[] = [];
  // `deque` holds indices whose values are strictly decreasing.
  const deque: number[] = [];
  let head = 0;

  for (let i = 0; i < values.length; i++) {
    const current = values[i];

    // Drop indices that fall outside the current window.
    const windowStart = i - k + 1;
    while (head < deque.length && deque[head] < windowStart) {
      head++;
    }

    // Maintain decreasing order from front to back.
    while (deque.length > head && values[deque[deque.length - 1]] <= current) {
      deque.pop();
    }

    deque.push(i);

    // The window is full once we have seen at least `k` elements.
    if (i >= k - 1) {
      result.push(values[deque[head]]);
    }
  }

  return result;
}
