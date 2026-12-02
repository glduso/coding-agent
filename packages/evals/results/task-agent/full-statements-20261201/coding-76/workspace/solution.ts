function minWindow(s: string, t: string): string {
  const m = s.length;
  const n = t.length;
  if (m === 0 || n === 0 || n > m) return '';

  const need = new Map<string, number>();
  for (const ch of t) need.set(ch, (need.get(ch) ?? 0) + 1);

  const have = new Map<string, number>();
  let required = need.size; // distinct chars fully satisfied
  let formed = 0; // distinct chars currently satisfied

  let bestLen = Infinity;
  let bestStart = 0;
  let left = 0;

  for (let right = 0; right < m; right++) {
    const ch = s[right];
    const count = (have.get(ch) ?? 0) + 1;
    have.set(ch, count);
    if (need.has(ch) && count === need.get(ch)) formed++;

    while (left <= right && formed === required) {
      const windowLen = right - left + 1;
      if (windowLen < bestLen) {
        bestLen = windowLen;
        bestStart = left;
      }
      const leftCh = s[left];
      const leftCount = (have.get(leftCh) ?? 0) - 1;
      have.set(leftCh, leftCount);
      if (need.has(leftCh) && leftCount < need.get(leftCh)!) formed--;
      left++;
    }
  }

  return bestLen === Infinity ? '' : s.slice(bestStart, bestStart + bestLen);
}

export function solve(input: unknown): unknown {
  if (input === null || typeof input !== 'object') return '';
  const { s, t } = input as { s?: unknown; t?: unknown };
  if (typeof s !== 'string' || typeof t !== 'string') return '';
  return minWindow(s, t);
}
