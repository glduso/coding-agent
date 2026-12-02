/**
 * Product of Array Except Self.
 *
 * For each index i, return the product of every nums[j] where j !== i.
 * Division is intentionally avoided so that zero values are handled naturally.
 * Runs in O(n) time using one output array plus a single running suffix product.
 */
export function solve(input: unknown): unknown {
  const { nums } = input as { nums: number[] };
  const n = nums.length;
  const result = new Array<number>(n);

  // Forward pass: result[i] = product of nums[0..i-1] (empty product = 1).
  let prefix = 1;
  for (let i = 0; i < n; i++) {
    result[i] = prefix;
    prefix *= nums[i];
  }

  // Backward pass: multiply in the product of nums[i+1..n-1].
  let suffix = 1;
  for (let i = n - 1; i >= 0; i--) {
    result[i] *= suffix;
    suffix *= nums[i];
  }

  return result;
}
