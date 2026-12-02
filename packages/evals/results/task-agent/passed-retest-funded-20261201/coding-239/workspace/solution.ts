/**
 * 滑动窗口最大值（单调递减双端队列，O(n)）
 *
 * 队列中存放的是下标，且其对应的值单调递减：
 * - 队头始终是当前窗口最大值的下标；
 * - 新元素入队前，从队尾弹出所有不大于它的下标（它们不可能再成为最大值）；
 * - 队头下标若滑出窗口范围则弹出。
 */
export function solve(input: unknown): unknown {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('input must be an object with { nums, k }');
  }

  const { nums, k } = input as { nums?: unknown; k?: unknown };

  if (!Array.isArray(nums)) {
    throw new TypeError('input.nums must be an array');
  }
  const values = nums.map((value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new TypeError('input.nums must contain only numbers');
    }
    return value;
  });

  const n = values.length;
  const width = typeof k === 'number' ? Math.trunc(k) : Number.NaN;
  if (!Number.isFinite(width) || width < 1 || width > n) {
    throw new RangeError('input.k must satisfy 1 <= k <= nums.length');
  }

  const result: number[] = [];
  // 用数组模拟双端队列，head 指向队头位置
  const deque: number[] = [];
  let head = 0;

  for (let i = 0; i < n; i++) {
    const current = values[i]!;

    // 队尾元素不大于当前值时出队，保持值单调递减
    while (deque.length > head && values[deque[deque.length - 1]!]! <= current) {
      deque.pop();
    }
    deque.push(i);

    // 队头滑出窗口则移除
    while (deque[head]! <= i - width) {
      head++;
    }

    // 形成完整窗口后记录最大值
    if (i >= width - 1) {
      result.push(values[deque[head]!]!);
    }
  }

  return result;
}

export default solve;
