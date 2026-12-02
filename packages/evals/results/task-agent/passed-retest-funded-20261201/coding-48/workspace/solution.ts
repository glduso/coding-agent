/**
 * 旋转图像（LeetCode 48）
 *
 * 给定 n x n 矩阵，返回其顺时针旋转 90 度后的结果。
 * 评测适配入口：input = { matrix: number[][] }
 */
export function solve(input: unknown): unknown {
  const payload = input as { matrix?: unknown } | null | undefined;
  const matrix = payload?.matrix;
  if (!Array.isArray(matrix)) {
    throw new TypeError('solve(input): input.matrix must be a 2D array');
  }

  const n = matrix.length;
  if (n === 0) return [];

  for (let i = 0; i < n; i++) {
    const row = matrix[i];
    if (!Array.isArray(row) || row.length !== n) {
      throw new TypeError('solve(input): input.matrix must be an n x n square matrix');
    }
  }

  // 顺时针旋转 90 度等价于：先求转置，再左右翻转每一行。
  const rotated: number[][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const row: number[] = new Array(n);
    for (let j = 0; j < n; j++) {
      // 旋转后位置 (i, j) 的值来自原矩阵的 (n - 1 - j, i)
      row[j] = matrix[n - 1 - j][i] as number;
    }
    rotated[i] = row;
  }

  return rotated;
}
