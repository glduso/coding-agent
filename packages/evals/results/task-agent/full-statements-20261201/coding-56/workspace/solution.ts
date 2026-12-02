export function solve(input: unknown): unknown {
  const intervals = (input as { intervals?: unknown } | null | undefined)?.intervals;
  if (!Array.isArray(intervals) || intervals.length === 0) return [];

  const pairs: [number, number][] = [];
  for (const item of intervals) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const start = Number(item[0]);
    const end = Number(item[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    pairs.push([start, end]);
  }
  if (pairs.length === 0) return [];

  pairs.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  const merged: [number, number][] = [pairs[0].slice() as [number, number]];
  for (let i = 1; i < pairs.length; i++) {
    const [start, end] = pairs[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  return merged.map(([start, end]) => [start, end]);
}
