export function solve(input: unknown): unknown {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('input must be an object with nums and k');
  }

  const { nums, k } = input as { nums?: unknown; k?: unknown };

  if (!Array.isArray(nums)) {
    throw new TypeError('nums must be an array');
  }
  if (typeof k !== 'number' || !Number.isInteger(k)) {
    throw new TypeError('k must be an integer');
  }
  if (k < 1 || k > nums.length) {
    throw new RangeError('k must satisfy 1 <= k <= nums.length');
  }

  const values: number[] = nums.map((value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new TypeError('every element of nums must be a number');
    }
    return value;
  });

  // Monotonic decreasing deque of indices; head holds the current window max.
  const deque: number[] = [];
  let head = 0;
  const result: number[] = [];

  for (let i = 0; i < values.length; i++) {
    // Drop indices that fell out of the window.
    while (head < deque.length && deque[head] <= i - k) {
      head++;
    }
    // Maintain decreasing order.
    while (deque.length > head && values[deque[deque.length - 1]] <= values[i]) {
      deque.pop();
    }
    deque.push(i);
    if (i >= k - 1) {
      result.push(values[deque[head]]);
    }
  }

  return result;
}
