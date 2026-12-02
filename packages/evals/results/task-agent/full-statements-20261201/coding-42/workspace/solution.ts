/**
 * Trapping Rain Water (LeetCode 42).
 *
 * Two-pointer approach with O(1) extra space (equivalent to prefix/suffix max):
 * at any step the smaller side's tallest bar seen so far is a valid bound for
 * the water level at that pointer, so we can settle that column immediately.
 *
 * Time: O(n), Space: O(1).
 */
export function solve(input: unknown): unknown {
  const raw = (input as { height?: unknown } | null | undefined)?.height;
  if (!Array.isArray(raw)) return 0;

  const height = raw.map((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  });

  const n = height.length;
  if (n < 3) return 0;

  let left = 0;
  let right = n - 1;
  let leftMax = 0;
  let rightMax = 0;
  let trapped = 0;

  while (left < right) {
    const hl = height[left];
    const hr = height[right];
    if (hl < hr) {
      if (hl >= leftMax) leftMax = hl;
      else trapped += leftMax - hl;
      left++;
    } else {
      if (hr >= rightMax) rightMax = hr;
      else trapped += rightMax - hr;
      right--;
    }
  }

  return trapped;
}
