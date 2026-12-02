export function solve(input: unknown): unknown {
  const { s, t } = (input ?? {}) as { s?: unknown; t?: unknown };
  if (typeof s !== 'string' || typeof t !== 'string') {
    throw new TypeError('solve expects { s: string, t: string }');
  }

  const m = s.length;
  const n = t.length;

  if (n === 0) return '';
  if (m === 0 || n > m) return '';

  // 统计 t 中每个字符所需次数
  const need = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const c = t[i];
    need.set(c, (need.get(c) ?? 0) + 1);
  }

  const required = need.size; // 需要被满足的不同字符种类数
  let satisfied = 0; // 已满足（窗口内数量 >= 需求）的字符种类数

  const window = new Map<string, number>();
  let left = 0;
  let bestStart = 0;
  let bestLen = Infinity;

  for (let right = 0; right < m; right++) {
    const c = s[right];
    const demand = need.get(c);
    if (demand !== undefined) {
      const count = (window.get(c) ?? 0) + 1;
      window.set(c, count);
      if (count === demand) satisfied++;
    }

    // 当窗口已覆盖 t，尝试收缩左边界以求得最小窗口
    while (satisfied === required) {
      const len = right - left + 1;
      if (len < bestLen) {
        bestLen = len;
        bestStart = left;
        if (len === n) break; // 已达到理论最小长度，无法更短
      }
      const lc = s[left];
      const lDemand = need.get(lc);
      if (lDemand !== undefined) {
        const count = (window.get(lc) ?? 0) - 1;
        window.set(lc, count);
        if (count < lDemand) satisfied--;
      }
      left++;
    }
  }

  return bestLen === Infinity ? '' : s.slice(bestStart, bestStart + bestLen);
}
