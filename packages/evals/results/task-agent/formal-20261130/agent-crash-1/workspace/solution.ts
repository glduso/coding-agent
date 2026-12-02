export function solve(input: unknown): unknown {
  const strs: string[] = Array.isArray((input as { strs?: unknown })?.strs)
    ? ((input as { strs: unknown[] }).strs as string[])
    : [];

  const groups = new Map<string, string[]>();

  for (const word of strs) {
    const key = Array.from(word).sort().join('');
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(word);
    } else {
      groups.set(key, [word]);
    }
  }

  return Array.from(groups.values());
}
