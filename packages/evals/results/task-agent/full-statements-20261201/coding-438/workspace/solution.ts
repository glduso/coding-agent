const A = 97;
const ALPHABET_SIZE = 26;

/**
 * Find all starting indices of substrings in `s` that are anagrams of `p`.
 * Uses a fixed-size sliding window with character counts: O(|s| + |p|) time.
 */
export function solve(input: unknown): unknown {
  const { s, p } = (input ?? {}) as { s?: unknown; p?: unknown };
  if (typeof s !== 'string' || typeof p !== 'string' || p.length === 0) return [];

  const n = s.length;
  const m = p.length;
  if (m > n) return [];

  const need = new Array<number>(ALPHABET_SIZE).fill(0);
  for (let i = 0; i < m; i++) need[p.charCodeAt(i) - A]++;

  const window = new Array<number>(ALPHABET_SIZE).fill(0);
  let matches = 0; // number of letters whose current count equals the required count
  for (let i = 0; i < ALPHABET_SIZE; i++) if (need[i] === 0) matches++;

  const result: number[] = [];

  for (let right = 0; right < n; right++) {
    const add = s.charCodeAt(right) - A;
    if (add >= 0 && add < ALPHABET_SIZE) {
      if (window[add] === need[add]) matches--;
      window[add]++;
      if (window[add] === need[add]) matches++;
    }

    const left = right - m + 1;
    if (left >= 0) {
      if (matches === ALPHABET_SIZE) result.push(left);

      const drop = s.charCodeAt(left) - A;
      if (drop >= 0 && drop < ALPHABET_SIZE) {
        if (window[drop] === need[drop]) matches--;
        window[drop]--;
        if (window[drop] === need[drop]) matches++;
      }
    }
  }

  return result;
}
