/**
 * 3Sum: return all unique triplets [a, b, c] with a + b + c === 0.
 * Adapter entry point: solve({ nums: number[] }) -> number[][]
 */
export function solve(input: unknown): unknown {
  const nums = extractNums(input);
  const arr = nums.slice().sort((a, b) => a - b);
  const n = arr.length;
  const result: number[][] = [];

  if (n < 3) return result;

  for (let i = 0; i < n - 2; i++) {
    // Smallest possible sum is already positive: no further triplet can hit 0.
    if (arr[i] > 0) break;
    // Skip duplicate values for the first element to avoid duplicate triplets.
    if (i > 0 && arr[i] === arr[i - 1]) continue;

    let left = i + 1;
    let right = n - 1;

    while (left < right) {
      const sum = arr[i] + arr[left] + arr[right];
      if (sum === 0) {
        result.push([arr[i], arr[left], arr[right]]);
        // Skip duplicates for the second and third elements.
        while (left < right && arr[left] === arr[left + 1]) left++;
        while (left < right && arr[right] === arr[right - 1]) right--;
        left++;
        right--;
      } else if (sum < 0) {
        left++;
      } else {
        right--;
      }
    }
  }

  return result;
}

function extractNums(input: unknown): number[] {
  if (Array.isArray(input)) return input as number[];
  if (input && typeof input === 'object' && 'nums' in input) {
    const candidate = (input as { nums?: unknown }).nums;
    if (Array.isArray(candidate)) return candidate as number[];
  }
  return [];
}
