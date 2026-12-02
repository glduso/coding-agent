/**
 * 岛屿数量：统计网格中由上下左右四方向连通形成的陆地（'1'）分量个数。
 * 使用显式栈的迭代式 DFS，避免最大 300x300 网格递归导致的栈溢出。
 */
export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { grid?: unknown };
  const grid = data.grid;
  if (!Array.isArray(grid) || grid.length === 0) return 0;

  const rows = grid.length;
  const cols = Array.isArray(grid[0]) ? (grid[0] as unknown[]).length : 0;
  if (cols === 0) return 0;

  // 使用副本标记访问，避免修改调用方传入的数据
  const visited: boolean[][] = Array.from({ length: rows }, (_, r) => {
    const row = grid[r];
    const width = Array.isArray(row) ? row.length : 0;
    return new Array<boolean>(Math.max(width, cols)).fill(false);
  });

  const isLand = (r: number, c: number): boolean => {
    const row = (grid as unknown[])[r];
    if (!Array.isArray(row)) return false;
    return row[c] === '1';
  };

  const stackR: number[] = [];
  const stackC: number[] = [];
  let count = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isLand(r, c) || visited[r][c]) continue;

      count++;
      visited[r][c] = true;
      stackR.push(r);
      stackC.push(c);

      while (stackR.length > 0) {
        const cr = stackR.pop() as number;
        const cc = stackC.pop() as number;

        if (cr > 0 && !visited[cr - 1][cc] && isLand(cr - 1, cc)) {
          visited[cr - 1][cc] = true;
          stackR.push(cr - 1);
          stackC.push(cc);
        }
        if (cr + 1 < rows && !visited[cr + 1][cc] && isLand(cr + 1, cc)) {
          visited[cr + 1][cc] = true;
          stackR.push(cr + 1);
          stackC.push(cc);
        }
        if (cc > 0 && !visited[cr][cc - 1] && isLand(cr, cc - 1)) {
          visited[cr][cc - 1] = true;
          stackR.push(cr);
          stackC.push(cc - 1);
        }
        if (cc + 1 < cols && !visited[cr][cc + 1] && isLand(cr, cc + 1)) {
          visited[cr][cc + 1] = true;
          stackR.push(cr);
          stackC.push(cc + 1);
        }
      }
    }
  }

  return count;
}
