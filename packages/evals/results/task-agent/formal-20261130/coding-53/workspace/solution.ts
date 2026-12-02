export function solve(input: unknown): unknown {
  const nums = (input as { nums: number[] }).nums;
  let bestEndingHere = nums[0];
  let best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    const n = nums[i];
    bestEndingHere = bestEndingHere > 0 ? bestEndingHere + n : n;
    if (bestEndingHere > best) best = bestEndingHere;
  }
  return best;
}
