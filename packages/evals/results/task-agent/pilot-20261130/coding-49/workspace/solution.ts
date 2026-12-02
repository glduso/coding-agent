/**
 * Group Anagrams
 *
 * Given a list of strings, group the strings that are anagrams of one another.
 * Order of the groups and of the words within each group does not matter.
 *
 * Two strings are anagrams when they contain exactly the same multiset of
 * characters. A canonical key for a string is therefore its characters sorted:
 * anagrams share the same sorted key.
 */

type AnagramsInput = { strs: string[] };

function asStringList(input: unknown): string[] {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('solve(input): input must be an object with a "strs" array');
  }
  const strs = (input as Partial<AnagramsInput>).strs;
  if (!Array.isArray(strs)) {
    throw new TypeError('solve(input): input.strs must be an array of strings');
  }
  for (const value of strs) {
    if (typeof value !== 'string') {
      throw new TypeError('solve(input): every entry of input.strs must be a string');
    }
  }
  return strs as string[];
}

function canonicalKey(value: string): string {
  // Sort by code unit so the key is stable regardless of locale.
  return value.split('').sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join('');
}

export function solve(input: unknown): unknown {
  const strs = asStringList(input);

  const groups = new Map<string, string[]>();
  for (const word of strs) {
    const key = canonicalKey(word);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, [word]);
    } else {
      existing.push(word);
    }
  }

  return Array.from(groups.values());
}
