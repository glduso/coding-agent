interface ThreeSumInput {
  nums?: number[];
}

function toNums(input: unknown): number[] {
  if (input && typeof input === 'object' && 'nums' in (input as Record<string, unknown>)) {
    const raw = (input as ThreeSumInput).nums;
    if (Array.isArray(raw)) {
      return raw.map((value) => Number(value));
    }
  }
  return [];
}

export function solve(input: unknown): unknown {
  const nums = toNums(input);
  const n = nums.length;
  if (n < 3) return [];

  const sorted = [...nums].sort((a, b) => a - b);
  const result: number[][] = [];

  for (let i = 0; i + 2 < n; i += 1) {
    // 跳过与上一个固定值重复的起点，避免产生重复三元组
    if (i > 0 && sorted[i] === sorted[i - 1]) continue;
    // 最小的三个数之和已大于 0，后续固定值只会更大
    if (sorted[i] > 0) break;

    let left = i + 1;
    let right = n - 1;
    while (left < right) {
      const sum = sorted[i] + sorted[left] + sorted[right];
      if (sum === 0) {
        result.push([sorted[i], sorted[left], sorted[right]]);
        const leftValue = sorted[left];
        const rightValue = sorted[right];
        left += 1;
        right -= 1;
        while (left < right && sorted[left] === leftValue) left += 1;
        while (left < right && sorted[right] === rightValue) right -= 1;
      } else if (sum < 0) {
        left += 1;
      } else {
        right -= 1;
      }
    }
  }

  return result;
}
