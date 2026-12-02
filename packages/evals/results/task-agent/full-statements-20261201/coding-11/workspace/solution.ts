export function solve(input: unknown): unknown {
  const height = (input as { height?: unknown } | null | undefined)?.height;
  if (!Array.isArray(height)) {
    throw new TypeError('solve: input.height must be an array of numbers');
  }

  const n = height.length;
  for (let i = 0; i < n; i++) {
    const v = height[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new TypeError('solve: input.height must contain only finite numbers');
    }
  }
  if (n < 2) {
    throw new RangeError('solve: input.height must contain at least 2 elements');
  }

  // Container With Most Water: two pointers, O(n) time, O(1) space.
  let left = 0;
  let right = n - 1;
  let best = 0;

  while (left < right) {
    const h: number = Math.min(height[left], height[right]);
    const area = h * (right - left);
    if (area > best) best = area;

    // Moving the shorter line inward is the only way to possibly widen the
    // limiting height; moving the taller one can never improve the area.
    if (height[left] <= height[right]) {
      left++;
    } else {
      right--;
    }
  }

  return best;
}
