type Matrix = number[][];

function readMatrix(input: unknown): Matrix {
  const raw = input as { matrix?: unknown } | null | undefined;
  const matrix = raw && typeof raw === 'object' ? raw.matrix : undefined;
  if (!Array.isArray(matrix)) return [];
  return matrix.map((row) => (Array.isArray(row) ? row.slice() : []));
}

function rotateClockwise(matrix: Matrix): Matrix {
  const n = matrix.length;
  if (n === 0) return [];
  const result: Matrix = Array.from({ length: n }, () => new Array<number>(n));
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      result[row]![col] = matrix[n - 1 - col]![row] as number;
    }
  }
  return result;
}

export function solve(input: unknown): unknown {
  return rotateClockwise(readMatrix(input));
}
