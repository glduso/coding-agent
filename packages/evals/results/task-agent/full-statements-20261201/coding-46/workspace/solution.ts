/**
 * LeetCode 46. Permutations
 *
 * Given an array of distinct integers, return all possible permutations.
 *
 * Runner adapter: solve(input) where input = { nums: number[] }.
 * Returns the permutations as number[][] (outer order is irrelevant).
 */
export function solve(input: unknown): unknown {
  const { nums } = (input ?? {}) as { nums?: number[] };
  const values = Array.isArray(nums) ? nums : [];

  const result: number[][] = [];
  const n = values.length;
  if (n === 0) return result;

  const used: boolean[] = new Array(n).fill(false);
  const path: number[] = [];

  const backtrack = (): void => {
    if (path.length === n) {
      result.push([...path]);
      return;
    }
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(values[i] as number);
      backtrack();
      path.pop();
      used[i] = false;
    }
  };

  backtrack();
  return result;
}

/** Alias matching the official template signature. */
export function permute(nums: number[]): number[][] {
  return solve({ nums }) as number[][];
}
