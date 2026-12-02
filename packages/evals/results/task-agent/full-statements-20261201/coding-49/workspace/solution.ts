export function solve(input: unknown): unknown {
  const { strs } = input as { strs: string[] };
  const groups = new Map<string, string[]>();

  for (const word of strs) {
    const key = word.split("").sort().join("");
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(word);
    } else {
      groups.set(key, [word]);
    }
  }

  return Array.from(groups.values());
}
