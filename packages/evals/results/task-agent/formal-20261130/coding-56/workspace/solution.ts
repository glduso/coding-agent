type Interval = [number, number];

function toInterval(value: unknown): Interval {
  if (!Array.isArray(value) || value.length < 2) {
    throw new TypeError('Each interval must be an array of two numbers');
  }
  const start = Number(value[0]);
  const end = Number(value[1]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new TypeError('Interval bounds must be finite numbers');
  }
  return [start, Math.max(start, end)];
}

export function solve(input: unknown): unknown {
  const raw = (input as { intervals?: unknown } | null | undefined)?.intervals;
  if (!Array.isArray(raw)) return [];

  const intervals = raw.map(toInterval).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged: Interval[] = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    // Closed intervals: touching endpoints (last[1] >= start) merge too.
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  return merged;
}
