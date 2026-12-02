export function solve(input: unknown): unknown {
  const payload = (input ?? {}) as { s?: unknown };
  const s = typeof payload.s === 'string' ? payload.s : '';

  const lastSeen = new Map<string, number>();
  let start = 0;
  let best = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const prev = lastSeen.get(ch);
    if (prev !== undefined && prev >= start) start = prev + 1;
    lastSeen.set(ch, i);
    const length = i - start + 1;
    if (length > best) best = length;
  }

  return best;
}
