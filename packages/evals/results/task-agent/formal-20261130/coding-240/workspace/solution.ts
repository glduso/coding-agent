/**
 * Search a 2D Matrix II
 *
 * Each row is sorted ascending left-to-right and each column is sorted
 * ascending top-to-bottom. Decide whether `target` occurs in the matrix.
 *
 * Strategy: start at the top-right corner and walk the "staircase". At any
 * cell, everything to the left is smaller and everything below is larger, so we
 * can eliminate a whole row or column per step: O(rows + cols) time, O(1) space.
 */
export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { matrix?: unknown; target?: unknown };
  const rawMatrix = data.matrix;
  const target = data.target;

  if (!Array.isArray(rawMatrix) || rawMatrix.length === 0) return false;
  if (typeof target !== 'number' || Number.isNaN(target)) return false;

  const matrix = rawMatrix as unknown[];
  const rows = matrix.length;
  const first = matrix[0];
  if (!Array.isArray(first) || first.length === 0) return false;

  const cols = Math.min(...matrix.map((row) => (Array.isArray(row) ? row.length : 0)));

  let row = 0;
  let col = cols - 1;

  while (row < rows && col >= 0) {
    const line = matrix[row];
    if (!Array.isArray(line)) return false;
    const value = line[col];
    if (typeof value !== 'number') return false;

    if (value === target) return true;
    if (value > target) {
      col -= 1; // this column below is larger, so drop the column
    } else {
      row += 1; // this row to the left is smaller, so drop the row
    }
  }

  return false;
}
