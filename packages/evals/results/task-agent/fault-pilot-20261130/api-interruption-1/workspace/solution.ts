export function solve(input: unknown): unknown {
  const strs = (input as { strs?: unknown } | null | undefined)?.strs;
  if (!Array.isArray(strs)) return [];

  const groups = new Map<string, string[]>();
  for (const word of strs as string[]) {
    const key = [...word].sort().join('');
    const group = groups.get(key);
    if (group) group.push(word);
    else groups.set(key, [word]);
  }
  return [...groups.values()];
}
