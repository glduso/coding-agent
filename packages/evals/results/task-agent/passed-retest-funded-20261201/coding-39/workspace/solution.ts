type CombinationSumInput = {
  candidates: number[];
  target: number;
};

function parseInput(input: unknown): CombinationSumInput {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('input must be an object with candidates and target');
  }
  const { candidates, target } = input as Record<string, unknown>;
  if (!Array.isArray(candidates)) {
    throw new TypeError('candidates must be an array of numbers');
  }
  for (const value of candidates) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError('candidates must contain finite numbers');
    }
  }
  if (typeof target !== 'number' || !Number.isFinite(target)) {
    throw new TypeError('target must be a finite number');
  }
  return { candidates: candidates as number[], target };
}

/**
 * 组合总和：候选数互不重复、每个数可无限次重复选取，
 * 返回所有和为 target 的不同组合（组合内非递减，避免重复组合）。
 */
export function solve(input: unknown): number[][] {
  const { candidates, target } = parseInput(input);

  const sorted = [...candidates].filter((value) => value > 0).sort((a, b) => a - b);
  const result: number[][] = [];

  if (target < 0 || sorted.length === 0) {
    return result;
  }

  const path: number[] = [];

  const backtrack = (start: number, remaining: number): void => {
    if (remaining === 0) {
      result.push([...path]);
      return;
    }
    for (let i = start; i < sorted.length; i += 1) {
      const value = sorted[i];
      if (value > remaining) {
        // 已升序排序，后续候选更大，可直接剪枝
        break;
      }
      path.push(value);
      // 传 i 而非 i + 1：允许同一个数字被重复选取
      backtrack(i, remaining - value);
      path.pop();
    }
  };

  backtrack(0, target);
  return result;
}

export default solve;
