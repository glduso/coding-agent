/**
 * 字母异位词分组
 * 对每个字符串生成"字符排序"签名，用 Map 按签名聚合。
 */
export function solve(input: unknown): unknown {
  const data = input as { strs?: unknown } | null | undefined;
  const raw = data && typeof data === 'object' ? data.strs : undefined;
  const strs: string[] = Array.isArray(raw) ? raw.map((s) => String(s)) : [];

  const groups = new Map<string, string[]>();
  for (const s of strs) {
    const key = s.split('').sort().join('');
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(s);
    } else {
      groups.set(key, [s]);
    }
  }

  return Array.from(groups.values());
}
