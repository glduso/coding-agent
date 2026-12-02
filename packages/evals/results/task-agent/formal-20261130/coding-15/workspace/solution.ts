export function solve(input: unknown): unknown {
  const nums = (input as { nums?: unknown })?.nums;
  if (!Array.isArray(nums)) return [];
  const a = (nums as number[]).slice().sort((x, y) => x - y);
  const res: number[][] = [];
  const n = a.length;
  for (let i = 0; i < n - 2; i++) {
    if (i > 0 && a[i] === a[i - 1]) continue;
    if (a[i] > 0) break;
    let l = i + 1;
    let r = n - 1;
    while (l < r) {
      const sum = a[i] + a[l] + a[r];
      if (sum < 0) {
        l++;
      } else if (sum > 0) {
        r--;
      } else {
        res.push([a[i], a[l], a[r]]);
        l++;
        r--;
        while (l < r && a[l] === a[l - 1]) l++;
        while (l < r && a[r] === a[r + 1]) r--;
      }
    }
  }
  return res;
}
