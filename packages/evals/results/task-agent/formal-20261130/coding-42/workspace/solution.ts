/**
 * Trapping Rain Water.
 *
 * Given nonnegative unit-width bars, return the total units of water trapped
 * between them. Uses the two-pointer technique: the amount of water above a
 * bar is `min(maxLeft, maxRight) - height[i]`, and processing from whichever
 * side currently has the smaller wall guarantees that `min` is known.
 */
export function solve(input: unknown): unknown {
  const height = (input as { height?: readonly number[] } | null | undefined)?.height;
  if (!Array.isArray(height) || height.length < 3) return 0;

  let left = 0;
  let right = height.length - 1;
  let leftMax = height[left];
  let rightMax = height[right];
  let water = 0;

  while (left < right) {
    if (leftMax <= rightMax) {
      left++;
      if (height[left] > leftMax) {
        leftMax = height[left];
      } else {
        water += leftMax - height[left];
      }
    } else {
      right--;
      if (height[right] > rightMax) {
        rightMax = height[right];
      } else {
        water += rightMax - height[right];
      }
    }
  }

  return water;
}
