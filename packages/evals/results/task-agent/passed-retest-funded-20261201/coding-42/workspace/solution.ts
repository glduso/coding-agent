/**
 * 接雨水（Trapping Rain Water）
 * 评测入口：solve({ height: number[] }) -> number
 * 返回单位宽度柱子能接住的雨水总量。
 */
export function solve(input: unknown): number {
  const height = extractHeight(input);
  const n = height.length;
  if (n < 3) return 0;

  let left = 0;
  let right = n - 1;
  let leftMax = 0;
  let rightMax = 0;
  let total = 0;

  while (left < right) {
    if (height[left] <= height[right]) {
      if (height[left] >= leftMax) leftMax = height[left];
      else total += leftMax - height[left];
      left++;
    } else {
      if (height[right] >= rightMax) rightMax = height[right];
      else total += rightMax - height[right];
      right--;
    }
  }

  return total;
}

function extractHeight(input: unknown): number[] {
  let raw: unknown = input;

  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    raw = (raw as { height?: unknown }).height;
  }

  if (!Array.isArray(raw)) {
    throw new TypeError('solve expects input of shape { height: number[] }');
  }

  return raw.map((value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      throw new TypeError('height must contain finite numbers');
    }
    // 题目约束 height[i] >= 0，非负取整以保持语义
    return num <= 0 ? 0 : Math.floor(num);
  });
}
