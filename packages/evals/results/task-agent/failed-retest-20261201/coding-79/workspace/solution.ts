type Board = string[][];

function isBoard(value: unknown): value is Board {
  return (
    Array.isArray(value) &&
    value.every(
      (row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"),
    )
  );
}

export function solve(input: unknown): unknown {
  const { board, word } = (input ?? {}) as { board?: unknown; word?: unknown };

  if (!isBoard(board) || typeof word !== "string") {
    return false;
  }

  const m = board.length;
  const n = m > 0 ? board[0].length : 0;

  if (word.length === 0) return true;
  if (m === 0 || n === 0) return false;
  if (word.length > m * n) return false;

  // 快速剪枝：字母频次不足时无需搜索
  const counts = new Map<string, number>();
  for (const row of board) {
    for (const cell of row) {
      counts.set(cell, (counts.get(cell) ?? 0) + 1);
    }
  }
  for (const ch of word) {
    const left = counts.get(ch);
    if (left === undefined || left === 0) return false;
    counts.set(ch, left - 1);
  }

  const visit = (r: number, c: number, idx: number): boolean => {
    if (idx === word.length) return true;
    if (r < 0 || r >= m || c < 0 || c >= n) return false;

    const ch = board[r][c];
    if (ch !== word[idx]) return false;

    // 临时标记为已使用，回溯时恢复
    board[r][c] = "#";
    const next = idx + 1;
    const found =
      visit(r + 1, c, next) ||
      visit(r - 1, c, next) ||
      visit(r, c + 1, next) ||
      visit(r, c - 1, next);
    board[r][c] = ch;

    return found;
  };

  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (visit(r, c, 0)) return true;
    }
  }

  return false;
}
