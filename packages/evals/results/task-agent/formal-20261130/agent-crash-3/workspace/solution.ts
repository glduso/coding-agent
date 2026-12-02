export function solve(input: unknown): unknown {
  const height = (input as { height?: unknown } | null | undefined)?.height;
  if (!Array.isArray(height) || height.length < 2) return 0;

  let left = 0;
  let right = height.length - 1;
  let best = 0;

  while (left < right) {
    const hLeft = height[left] as number;
    const hRight = height[right] as number;
    const area = (right - left) * Math.min(hLeft, hRight);
    if (area > best) best = area;
    if (hLeft < hRight) left++;
    else right--;
  }

  return best;
}
