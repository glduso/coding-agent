export function solve(input: unknown): unknown {
  const { s, t } = (input ?? {}) as { s?: string; t?: string };
  const source = typeof s === 'string' ? s : '';
  const target = typeof t === 'string' ? t : '';

  if (target.length === 0 || target.length > source.length) return '';

  const need = new Map<string, number>();
  for (const ch of target) need.set(ch, (need.get(ch) ?? 0) + 1);

  const required = need.size;
  const window = new Map<string, number>();
  let formed = 0;
  let bestStart = 0;
  let bestLen = Infinity;
  let left = 0;

  for (let right = 0; right < source.length; right++) {
    const ch = source[right];
    const count = (window.get(ch) ?? 0) + 1;
    window.set(ch, count);
    const needed = need.get(ch);
    if (needed !== undefined && count === needed) formed++;

    while (formed === required) {
      const len = right - left + 1;
      if (len < bestLen) {
        bestLen = len;
        bestStart = left;
      }
      const leftCh = source[left];
      const leftCount = (window.get(leftCh) ?? 0) - 1;
      window.set(leftCh, leftCount);
      const leftNeeded = need.get(leftCh);
      if (leftNeeded !== undefined && leftCount < leftNeeded) formed--;
      left++;
    }
  }

  return bestLen === Infinity ? '' : source.slice(bestStart, bestStart + bestLen);
}
