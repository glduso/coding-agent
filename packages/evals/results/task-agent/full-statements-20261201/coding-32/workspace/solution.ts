/**
 * Longest Valid Parentheses.
 *
 * Returns the length of the longest contiguous substring that is a
 * correctly balanced parentheses sequence.
 *
 * Stack approach: keep the indices of unmatched ')' as barriers and the
 * indices of unmatched '(' on a stack. Scanning left to right, whenever we
 * hit a ')' we either pop a matching '(' or record the current index as a
 * new barrier; the distance from the most recent barrier gives the length of
 * the valid run ending here.
 *
 * Time  O(n)
 * Space O(n) worst case (decreasing stack of '(')
 */
export function solve(input: unknown): unknown {
  const s = (input as { s?: unknown } | null | undefined)?.s;
  if (typeof s !== 'string' || s.length === 0) return 0;

  const stack: number[] = [-1]; // barrier index of last unmatched ')'
  let best = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') {
      stack.push(i);
    } else if (ch === ')') {
      stack.pop();
      if (stack.length === 0) {
        stack.push(i); // unmatched ')': becomes the new barrier
      } else {
        const len = i - stack[stack.length - 1];
        if (len > best) best = len;
      }
    }
    // any other character is treated as a barrier reset below
    else {
      stack.length = 0;
      stack.push(i);
    }
  }

  return best;
}
