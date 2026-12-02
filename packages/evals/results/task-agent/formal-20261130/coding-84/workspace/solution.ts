/**
 * Largest Rectangle in Histogram.
 *
 * Given an array of nonnegative heights representing unit-width bars, return
 * the largest rectangular area that fits under the histogram.
 *
 * Approach: monotonic increasing stack of indices. Each bar is pushed once and
 * popped once, so the scan is O(n) time. A sentinel height of 0 appended at the
 * end guarantees every remaining bar is flushed from the stack.
 */
export function solve(input: unknown): unknown {
  const heights = (input as { heights?: unknown } | null | undefined)?.heights;
  if (!Array.isArray(heights)) return 0;

  const n = heights.length;
  if (n === 0) return 0;

  const stack: number[] = [];
  let best = 0;

  for (let i = 0; i <= n; i++) {
    // Sentinel bar of height 0 forces a full flush at the end of the scan.
    const current = i === n ? 0 : Math.max(0, Number(heights[i]) || 0);

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const topHeight = Math.max(0, Number(heights[top]) || 0);
      if (topHeight < current) break;

      stack.pop();
      const left = stack.length > 0 ? stack[stack.length - 1] + 1 : 0;
      const area = topHeight * (i - left);
      if (area > best) best = area;
    }

    stack.push(i);
  }

  return best;
}
