export function solve(input: unknown): unknown {
  const s = ((input as { s?: unknown } | null | undefined)?.s ?? '') as string;
  let best = 0;
  const stack: number[] = [-1];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') {
      stack.push(i);
    } else {
      stack.pop();
      if (stack.length === 0) {
        stack.push(i);
      } else {
        best = Math.max(best, i - stack[stack.length - 1]);
      }
    }
  }
  return best;
}
