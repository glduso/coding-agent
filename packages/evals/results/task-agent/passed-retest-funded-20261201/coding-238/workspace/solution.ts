export function solve(input: unknown): unknown {
  const nums = (input as { nums: number[] } | null | undefined)?.nums;
  if (!Array.isArray(nums)) {
    throw new TypeError('input.nums must be an array of numbers');
  }

  const n = nums.length;
  const answer: number[] = new Array(n);

  // 前缀积：answer[i] 先存放 nums[0..i-1] 的乘积
  let prefix = 1;
  for (let i = 0; i < n; i++) {
    answer[i] = prefix;
    prefix *= nums[i];
  }

  // 后缀积：从右往左累乘 nums[i+1..n-1]，与 answer[i] 相乘得到最终结果
  let suffix = 1;
  for (let i = n - 1; i >= 0; i--) {
    answer[i] *= suffix;
    suffix *= nums[i];
  }

  return answer;
}
