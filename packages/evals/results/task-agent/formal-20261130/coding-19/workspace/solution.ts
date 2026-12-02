export function solve(input: unknown): unknown {
  const { head, n } = input as { head: number[]; n: number };
  const list = Array.isArray(head) ? [...head] : [];
  const removeIndex = list.length - n;
  if (removeIndex >= 0 && removeIndex < list.length) {
    list.splice(removeIndex, 1);
  }
  return list;
}
