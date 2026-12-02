export function solve(input: unknown): unknown {
  const { candidates, target } = (input ?? {}) as {
    candidates?: number[];
    target?: number;
  };
  const values = Array.isArray(candidates) ? candidates.filter((n) => typeof n === 'number' && n > 0) : [];
  const goal = typeof target === 'number' ? target : 0;

  const sorted = [...new Set(values)].sort((a, b) => a - b).filter((n) => n <= goal);
  const results: number[][] = [];
  if (goal <= 0 || sorted.length === 0) return results;

  const path: number[] = [];
  const search = (start: number, remaining: number): void => {
    if (remaining === 0) {
      results.push([...path]);
      return;
    }
    for (let i = start; i < sorted.length; i += 1) {
      const value = sorted[i];
      if (value > remaining) break;
      path.push(value);
      search(i, remaining - value);
      path.pop();
    }
  };

  search(0, goal);
  return results;
}
