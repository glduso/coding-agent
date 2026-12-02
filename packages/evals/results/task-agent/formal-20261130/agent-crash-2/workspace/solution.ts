type SolveInput = { nums?: number[] | null } | null | undefined;

export function solve(input: unknown): unknown {
  const raw = (input as SolveInput)?.nums;
  if (!Array.isArray(raw) || raw.length === 0) return 0;

  const set = new Set<number>();
  for (const n of raw) {
    if (typeof n === 'number' && Number.isFinite(n)) set.add(n);
  }
  if (set.size === 0) return 0;

  let best = 0;
  for (const n of set) {
    if (set.has(n - 1)) continue;
    let current = n;
    let length = 1;
    while (set.has(current + 1)) {
      current += 1;
      length += 1;
    }
    if (length > best) best = length;
  }
  return best;
}
