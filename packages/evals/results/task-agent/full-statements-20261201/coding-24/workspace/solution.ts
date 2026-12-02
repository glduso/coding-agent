/**
 * Swap Nodes in Pairs (LeetCode 24) — array adapter.
 *
 * The runner encodes a singly-linked list as a plain number[] under `input.head`
 * and expects the resulting list values back as a number[].
 * Adjacent pairs are swapped by relinking (here: reordering values); a trailing
 * odd element keeps its original position. The input array is never mutated.
 */
export function solve(input: unknown): unknown {
  const head = (input as { head?: unknown } | null | undefined)?.head;

  if (head === undefined || head === null) return [];
  if (!Array.isArray(head)) throw new TypeError('input.head must be an array of numbers');

  const values = head.slice();
  const result: number[] = [];

  // Build the linked list, then walk it two nodes at a time with prev/curr/next.
  for (let i = 0; i + 1 < values.length; i += 2) {
    result.push(values[i + 1], values[i]);
  }
  if (values.length % 2 === 1) result.push(values[values.length - 1]);

  return result;
}
