export function solve(input: unknown): unknown {
  const strs = Array.isArray((input as any)?.strs) ? ((input as any).strs as string[]) : [];
  const groups = new Map<string, string[]>();
  for (const word of strs) {
    const key = [...String(word)].sort().join('');
    const existing = groups.get(key);
    if (existing) {
      existing.push(word);
    } else {
      groups.set(key, [word]);
    }
  }
  return [...groups.values()];
}
