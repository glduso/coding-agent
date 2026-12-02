/**
 * 最长有效括号（LeetCode 32）
 * 输入：{ s: string }，s 仅含 '(' 与 ')'
 * 输出：最长连续且格式正确的括号子串长度
 *
 * 单遍栈法：栈中保存「尚未匹配的下标」，栈底元素始终是
 * 当前有效段的左边界前一位（初始为 -1）。遇到 ')' 时弹出栈顶：
 *  - 若栈变空，说明该 ')' 无法匹配，把它作为新的基准下标入栈；
 *  - 若栈非空，则 i - 栈顶 即为以 i 结尾的最长有效括号长度。
 * 时间复杂度 O(n)，空间复杂度 O(n)。
 */
export function solve(input: unknown): unknown {
  const s = extractString(input);

  const stack: number[] = [-1];
  let best = 0;

  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') {
      stack.push(i);
    } else {
      stack.pop();
      if (stack.length === 0) {
        stack.push(i);
      } else {
        const length = i - stack[stack.length - 1];
        if (length > best) best = length;
      }
    }
  }

  return best;
}

function extractString(input: unknown): string {
  if (typeof input === 'string') return input;
  if (input !== null && typeof input === 'object') {
    const value = (input as { s?: unknown }).s;
    if (typeof value === 'string') return value;
    if (value === undefined || value === null) return '';
  }
  return String(input ?? '');
}
