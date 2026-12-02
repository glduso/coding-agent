export function solve(input: unknown): unknown {
  const nums = (input as { nums?: number[] } | null)?.nums ?? [];
  const values = Array.isArray(nums) ? nums.slice() : [];
  const result: number[][] = [];
  const used = new Array<boolean>(values.length).fill(false);
  const path: number[] = [];

  const backtrack = (): void => {
    if (path.length === values.length) {
      result.push(path.slice());
      return;
    }
    for (let i = 0; i < values.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(values[i]);
      backtrack();
      path.pop();
      used[i] = false;
    }
  };

  backtrack();
  return result;
}
