export function solve(input: unknown): unknown {
  const nums = (input as { nums?: unknown } | null | undefined)?.nums;
  if (!Array.isArray(nums)) throw new TypeError('input.nums must be an array of numbers');
  const values = nums.map((v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new TypeError('input.nums must contain only finite numbers');
    }
    return v;
  });

  const a = [...values].sort((x, y) => x - y);
  const result: number[][] = [];
  const n = a.length;

  for (let i = 0; i + 2 < n; i++) {
    if (i > 0 && a[i] === a[i - 1]) continue;
    // Smallest possible sum with this i already exceeds 0.
    if (a[i] + a[i + 1] + a[i + 2] > 0) break;
    // Largest possible sum with this i is still below 0.
    if (a[i] + a[n - 2] + a[n - 1] < 0) continue;

    let left = i + 1;
    let right = n - 1;
    const target = -a[i];

    while (left < right) {
      const sum = a[left] + a[right];
      if (sum < target) {
        left++;
      } else if (sum > target) {
        right--;
      } else {
        result.push([a[i], a[left], a[right]]);
        const leftValue = a[left];
        const rightValue = a[right];
        while (left < right && a[left] === leftValue) left++;
        while (left < right && a[right] === rightValue) right--;
      }
    }
  }

  return result;
}
