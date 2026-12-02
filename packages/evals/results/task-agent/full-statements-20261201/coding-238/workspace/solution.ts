export interface ProductInput {
  nums: number[];
}

function asNumberArray(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.map((v) => {
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) throw new Error('nums must contain finite numbers');
      return n;
    });
  }
  if (value && typeof value === 'object' && 'nums' in (value as Record<string, unknown>)) {
    return asNumberArray((value as Record<string, unknown>).nums);
  }
  throw new Error('Invalid input: expected { nums: number[] }');
}

/**
 * Product of Array Except Self (LeetCode 238).
 * No division; O(n) time; O(1) extra space excluding the output array.
 */
export function productExceptSelf(nums: number[]): number[] {
  const n = nums.length;
  const answer = new Array<number>(n);

  // Prefix pass: answer[i] = product of nums[0..i-1]
  let prefix = 1;
  for (let i = 0; i < n; i++) {
    answer[i] = prefix;
    prefix *= nums[i];
  }

  // Suffix pass: multiply by product of nums[i+1..n-1] on the fly
  let suffix = 1;
  for (let i = n - 1; i >= 0; i--) {
    answer[i] = answer[i] * suffix;
    suffix *= nums[i];
  }

  return answer;
}

export function solve(input: unknown): unknown {
  const nums = asNumberArray(input);
  if (nums.length < 2) throw new Error('nums must contain at least two values');
  return productExceptSelf(nums);
}
