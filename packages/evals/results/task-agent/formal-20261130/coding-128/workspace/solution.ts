export function solve(input: unknown): unknown {
  const nums = (input as { nums?: unknown } | null | undefined)?.nums;
  const list: number[] = Array.isArray(nums) ? (nums as number[]) : [];
  if (list.length === 0) return 0;

  const values = new Set<number>();
  for (const n of list) {
    if (typeof n === 'number' && Number.isFinite(n)) values.add(n);
  }

  let longest = 0;
  for (const n of values) {
    // Only expand from the start of a run (duplicates never extend a run).
    if (values.has(n - 1)) continue;
    let current = n;
    let length = 1;
    while (values.has(current + 1)) {
      current += 1;
      length += 1;
    }
    if (length > longest) longest = length;
  }
  return longest;
}
