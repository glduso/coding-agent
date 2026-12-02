const ALPHABET_SIZE = 26;
const LOWER_A = 'a'.charCodeAt(0);

function toFrequency(text: string): number[] {
  const counts = new Array<number>(ALPHABET_SIZE).fill(0);
  for (let i = 0; i < text.length; i += 1) {
    counts[text.charCodeAt(i) - LOWER_A] += 1;
  }
  return counts;
}

export function solve(input: unknown): unknown {
  const source = (input ?? {}) as { s?: unknown; p?: unknown };
  const s = typeof source.s === 'string' ? source.s : String(source.s ?? '');
  const p = typeof source.p === 'string' ? source.p : String(source.p ?? '');

  const result: number[] = [];
  const windowSize = p.length;
  if (windowSize === 0 || windowSize > s.length) {
    return result;
  }

  const needed = toFrequency(p);
  const window = toFrequency(s.slice(0, windowSize));

  let matches = 0;
  for (let i = 0; i < ALPHABET_SIZE; i += 1) {
    if (window[i] === needed[i]) {
      matches += 1;
    }
  }

  if (matches === ALPHABET_SIZE) {
    result.push(0);
  }

  for (let start = 1; start + windowSize <= s.length; start += 1) {
    const entering = s.charCodeAt(start + windowSize - 1) - LOWER_A;
    const leaving = s.charCodeAt(start - 1) - LOWER_A;

    if (entering === leaving) {
      // Window multiset unchanged.
    } else {
      if (window[leaving] === needed[leaving]) {
        matches -= 1;
      }
      window[leaving] -= 1;
      if (window[leaving] === needed[leaving]) {
        matches += 1;
      }

      if (window[entering] === needed[entering]) {
        matches -= 1;
      }
      window[entering] += 1;
      if (window[entering] === needed[entering]) {
        matches += 1;
      }
    }

    if (matches === ALPHABET_SIZE) {
      result.push(start);
    }
  }

  return result;
}
