export function solve(input: unknown): unknown {
  const candidate = input as { nums?: number[] } | null | undefined;
  const raw = candidate?.nums ?? [];
  const nums = Array.isArray(raw) ? raw : [];

  const values = new Set<number>();
  for (const n of nums) {
    if (typeof n === 'number' && Number.isInteger(n)) values.add(n);
  }

  let best = 0;
  for (const n of values) {
    // Only start counting from the beginning of a consecutive run.
    if (values.has(n - 1)) continue;
    let length = 1;
    while (values.has(n + length)) length += 1;
    if (length > best) best = length;
  }

  return best;
}
