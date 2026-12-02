/**
 * 矩阵置零：若元素为 0，则将其所在行和列的所有元素置为 0。
 * 使用常量额外空间（以首行、首列作为标记位）。
 */
export function solve(input: unknown): unknown {
  const data = input as { matrix?: number[][] } | null | undefined;
  const source = data?.matrix;
  if (!Array.isArray(source) || source.length === 0 || !Array.isArray(source[0])) {
    return [];
  }

  const matrix: number[][] = source.map((row) => row.slice());
  const m = matrix.length;
  const n = matrix[0].length;

  let firstRowHasZero = false;
  let firstColHasZero = false;

  // 记录首行、首列本身是否含零
  for (let j = 0; j < n; j++) {
    if (matrix[0][j] === 0) {
      firstRowHasZero = true;
      break;
    }
  }
  for (let i = 0; i < m; i++) {
    if (matrix[i][0] === 0) {
      firstColHasZero = true;
      break;
    }
  }

  // 用首行、首列作为标记位
  for (let i = 1; i < m; i++) {
    for (let j = 1; j < n; j++) {
      if (matrix[i][j] === 0) {
        matrix[i][0] = 0;
        matrix[0][j] = 0;
      }
    }
  }

  // 依据标记位置零（跳过首行、首列）
  for (let i = 1; i < m; i++) {
    for (let j = 1; j < n; j++) {
      if (matrix[i][0] === 0 || matrix[0][j] === 0) {
        matrix[i][j] = 0;
      }
    }
  }

  // 最后处理首行
  if (firstRowHasZero) {
    for (let j = 0; j < n; j++) {
      matrix[0][j] = 0;
    }
  }
  // 最后处理首列
  if (firstColHasZero) {
    for (let i = 0; i < m; i++) {
      matrix[i][0] = 0;
    }
  }

  return matrix;
}
