export function solve(input: unknown): unknown {
  const strs = Array.isArray((input as { strs?: unknown })?.strs)
    ? ((input as { strs: unknown[] }).strs as unknown[])
    : [];
  const groups = new Map<string, string[]>();
  for (const raw of strs) {
    const word = String(raw);
    const key = word.split('').sort().join('');
    const bucket = groups.get(key);
    if (bucket) bucket.push(word);
    else groups.set(key, [word]);
  }
  return Array.from(groups.values());
}
