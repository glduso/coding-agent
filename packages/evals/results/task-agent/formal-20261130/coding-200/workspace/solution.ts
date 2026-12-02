/**
 * Number of Islands
 *
 * Counts the number of four-directionally connected components of land ('1')
 * in a rectangular grid. Implemented with an iterative flood fill so that
 * large grids cannot overflow the call stack.
 */
export function solve(input: unknown): unknown {
  const grid = (input as { grid?: unknown } | null)?.grid;
  if (!Array.isArray(grid) || grid.length === 0) return 0;

  const rows = grid.length;
  const width = Array.isArray(grid[0]) ? (grid[0] as unknown[]).length : 0;
  if (width === 0) return 0;

  const isLand = (r: number, c: number): boolean => {
    const row = grid[r];
    if (!Array.isArray(row)) return false;
    const cell = (row as unknown[])[c];
    return cell === '1' || cell === 1;
  };

  const visited: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(width).fill(false),
  );

  let islands = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < width; c++) {
      if (visited[r][c] || !isLand(r, c)) continue;

      islands++;
      visited[r][c] = true;
      const stack: Array<[number, number]> = [[r, c]];

      while (stack.length > 0) {
        const [cr, cc] = stack.pop() as [number, number];
        const neighbours: Array<[number, number]> = [
          [cr - 1, cc],
          [cr + 1, cc],
          [cr, cc - 1],
          [cr, cc + 1],
        ];
        for (const [nr, nc] of neighbours) {
          if (nr < 0 || nr >= rows || nc < 0 || nc >= width) continue;
          if (visited[nr][nc] || !isLand(nr, nc)) continue;
          visited[nr][nc] = true;
          stack.push([nr, nc]);
        }
      }
    }
  }

  return islands;
}
