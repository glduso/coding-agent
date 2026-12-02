export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { s?: unknown; p?: unknown };
  const s = typeof data.s === 'string' ? data.s : '';
  const p = typeof data.p === 'string' ? data.p : '';
  const m = p.length;
  const n = s.length;
  if (m === 0 || m > n) return [];

  const base = 'a'.charCodeAt(0);
  const need = new Array<number>(26).fill(0);
  const window = new Array<number>(26).fill(0);
  for (let i = 0; i < m; i++) {
    need[p.charCodeAt(i) - base]++;
    window[s.charCodeAt(i) - base]++;
  }

  const result: number[] = [];
  let matches = 0;
  for (let i = 0; i < 26; i++) if (need[i] === window[i]) matches++;

  if (matches === 26) result.push(0);

  for (let start = 1; start + m <= n; start++) {
    const leaving = s.charCodeAt(start - 1) - base;
    const entering = s.charCodeAt(start + m - 1) - base;
    if (leaving === entering) {
      if (matches === 26) result.push(start);
      continue;
    }
    if (window[leaving] === need[leaving]) matches--;
    window[leaving]--;
    if (window[leaving] === need[leaving]) matches++;

    if (window[entering] === need[entering]) matches--;
    window[entering]++;
    if (window[entering] === need[entering]) matches++;

    if (matches === 26) result.push(start);
  }

  return result;
}
