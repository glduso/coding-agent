/**
 * Rotate Image (LeetCode 48)
 *
 * Given an n x n matrix representing an image, rotate it 90 degrees clockwise.
 * The rotation is performed in place on the input matrix (official requirement),
 * and the rotated matrix is also returned for this runner's JSON adapter.
 */
export function solve(input: unknown): unknown {
  const matrix = (input as { matrix?: unknown } | null | undefined)?.matrix;
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('input.matrix must be a nonempty 2D array');
  }
  const rows = matrix as number[][];
  const n = rows.length;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== n) {
      throw new Error('matrix must be square (n x n)');
    }
  }

  // 1) Transpose the matrix in place: element (i, j) <-> (j, i).
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const tmp = rows[i][j];
      rows[i][j] = rows[j][i];
      rows[j][i] = tmp;
    }
  }

  // 2) Reverse each row in place; transpose + row reversal = 90deg clockwise.
  for (let i = 0; i < n; i++) {
    for (let left = 0, right = n - 1; left < right; left++, right--) {
      const tmp = rows[i][left];
      rows[i][left] = rows[i][right];
      rows[i][right] = tmp;
    }
  }

  return rows;
}
