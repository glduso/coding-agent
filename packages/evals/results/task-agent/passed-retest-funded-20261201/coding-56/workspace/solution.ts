export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { intervals?: unknown };
  const raw = data.intervals;
  if (!Array.isArray(raw)) return [];

  const intervals: number[][] = [];
  for (const item of raw) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const start = Number(item[0]);
    const end = Number(item[1]);
    intervals.push([start, end]);
  }

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged: number[][] = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  return merged;
}
