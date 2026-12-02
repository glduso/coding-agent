/**
 * 字母异位词分组
 *
 * 思路：互为字母异位词的字符串，其字符排序后的结果相同。
 * 因此以「排序后的字符串」作为签名（key），用 Map 聚合分组。
 * 时间复杂度 O(n * k log k)，其中 n = strs.length，k = 单词最大长度；
 * 空间复杂度 O(n * k) 用于存储结果与签名。
 */
export function solve(input: unknown): unknown {
  const { strs } = (input ?? {}) as { strs?: unknown };
  if (!Array.isArray(strs)) {
    return [];
  }

  const groups = new Map<string, string[]>();
  for (const word of strs as string[]) {
    const s = typeof word === 'string' ? word : String(word ?? '');
    const signature = s.split('').sort().join('');
    const bucket = groups.get(signature);
    if (bucket) {
      bucket.push(s);
    } else {
      groups.set(signature, [s]);
    }
  }

  return Array.from(groups.values());
}
