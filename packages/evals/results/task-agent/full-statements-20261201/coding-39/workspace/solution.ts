type CombinationSumInput = {
  candidates: number[];
  target: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseInput(input: unknown): CombinationSumInput {
  if (!isRecord(input)) {
    throw new TypeError('solve(input) expects an object {candidates:number[], target:number}');
  }

  const { candidates, target } = input;

  if (!Array.isArray(candidates) || !candidates.every((c) => typeof c === 'number' && Number.isFinite(c))) {
    throw new TypeError('candidates must be an array of numbers');
  }
  if (typeof target !== 'number' || !Number.isFinite(target)) {
    throw new TypeError('target must be a number');
  }

  return { candidates: candidates as number[], target };
}

/**
 * Combination Sum: all distinct combinations of `candidates` (each may be reused
 * unlimited times) whose sum equals `target`. Returned order is unspecified.
 */
export function solve(input: unknown): unknown {
  const { candidates, target } = parseInput(input);

  // Only positive values can participate in a positive sum; sort ascending for pruning.
  const values = [...new Set(candidates)].filter((c) => c > 0).sort((a, b) => a - b);

  const results: number[][] = [];
  const current: number[] = [];

  const backtrack = (start: number, remaining: number): void => {
    if (remaining === 0) {
      results.push(current.slice());
      return;
    }

    for (let i = start; i < values.length; i++) {
      const value = values[i];
      // Sorted ascending: this value and all later ones are too large.
      if (value > remaining) break;

      current.push(value);
      // Passing `i` (not i + 1) allows reusing the same value.
      backtrack(i, remaining - value);
      current.pop();
    }
  };

  backtrack(0, target);

  return results;
}

export default solve;
