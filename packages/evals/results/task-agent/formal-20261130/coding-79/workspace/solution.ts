/**
 * Word Search.
 *
 * input = { board: string[][], word: string }
 * Return true when `word` can be traced on the board using only horizontal or
 * vertical moves between neighbouring cells, never reusing the same cell twice.
 */

type Board = string[][];

function toBoard(value: unknown): Board {
  if (!Array.isArray(value)) return [];
  const rows: Board = [];
  for (const row of value) {
    if (!Array.isArray(row)) return [];
    rows.push(row.map((cell) => (cell == null ? '' : String(cell))));
  }
  return rows;
}

export function solve(input: unknown): unknown {
  if (input == null || typeof input !== 'object') return false;

  const record = input as Record<string, unknown>;
  const board = toBoard(record.board);
  const rawWord = record.word;
  const word = rawWord == null ? '' : String(rawWord);

  const height = board.length;
  const width = height > 0 ? board[0].length : 0;

  // An empty word is trivially traceable (nothing to match).
  if (word.length === 0) return true;
  if (height === 0 || width === 0) return false;

  const used: boolean[][] = Array.from({ length: height }, () =>
    new Array<boolean>(width).fill(false),
  );

  const directions: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  const search = (row: number, col: number, index: number): boolean => {
    if (board[row][col] !== word[index]) return false;
    if (index === word.length - 1) return true;

    used[row][col] = true;
    for (const [dRow, dCol] of directions) {
      const nextRow = row + dRow;
      const nextCol = col + dCol;
      if (nextRow < 0 || nextRow >= height) continue;
      if (nextCol < 0 || nextCol >= width) continue;
      if (used[nextRow][nextCol]) continue;
      if (search(nextRow, nextCol, index + 1)) {
        used[row][col] = false;
        return true;
      }
    }
    used[row][col] = false;
    return false;
  };

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      if (search(row, col, 0)) return true;
    }
  }
  return false;
}
