export function solve(input: unknown): unknown {
  const heights = (input as { heights?: unknown } | null | undefined)?.heights;
  if (!Array.isArray(heights) || heights.length === 0) return 0;

  // 单调递增栈，存储柱子下标；栈底先压入哨兵 -1 表示左边界不存在
  const stack: number[] = [];
  let maxArea = 0;

  for (let i = 0; i < heights.length; i++) {
    const h = Number(heights[i]);
    while (stack.length > 0 && Number(heights[stack[stack.length - 1]]) >= h) {
      const height = Number(heights[stack.pop() as number]);
      const leftBoundary = stack.length > 0 ? stack[stack.length - 1] : -1;
      const area = height * (i - leftBoundary - 1);
      if (area > maxArea) maxArea = area;
    }
    stack.push(i);
  }

  // 用右哨兵 n 处理栈中剩余柱子
  const n = heights.length;
  while (stack.length > 0) {
    const height = Number(heights[stack.pop() as number]);
    const leftBoundary = stack.length > 0 ? stack[stack.length - 1] : -1;
    const area = height * (n - leftBoundary - 1);
    if (area > maxArea) maxArea = area;
  }

  return maxArea;
}
