/**
 * Container With Most Water
 *
 * Given vertical lines at unit index spacing with heights `height[i]`,
 * find two lines that together with the x-axis form a container holding
 * the most water, and return that maximum area.
 *
 * Two-pointer scan: start with the widest container, then always advance
 * the pointer at the shorter line, since the width can only shrink and the
 * height is capped by the shorter line. O(n) time, O(1) space.
 */
export function solve(input: unknown): unknown {
  const data = input as { height?: number[] } | null | undefined;
  const height = data?.height ?? [];
  if (!Array.isArray(height) || height.length < 2) return 0;

  let left = 0;
  let right = height.length - 1;
  let best = 0;

  while (left < right) {
    const width = right - left;
    const hLeft = height[left];
    const hRight = height[right];
    const area = width * (hLeft < hRight ? hLeft : hRight);
    if (area > best) best = area;
    if (hLeft < hRight) left++;
    else right--;
  }

  return best;
}
