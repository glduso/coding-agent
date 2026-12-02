export function solve(input: unknown): unknown {
  const strs = (input as { strs: string[] }).strs;
  const groups = new Map<string, string[]>();

  for (const str of strs) {
    const key = [...str].sort().join('');
    const existing = groups.get(key);
    if (existing) {
      existing.push(str);
    } else {
      groups.set(key, [str]);
    }
  }

  return Array.from(groups.values());
}
