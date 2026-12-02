/**
 * Reverse Nodes in k-Group (array adapter).
 *
 * input  = { head: number[], k: number }
 * output = number[] where each complete group of k consecutive values is
 *          reversed; a trailing group with fewer than k values keeps its
 *          original order (per the official statement).
 *
 * The official problem requires actual pointer re-linking rather than value
 * swapping, so the values are first built into a singly linked list and the
 * groups are reversed by re-linking nodes in O(1) extra space, then the list
 * is serialized back to an array.
 */

interface ListNode {
  val: number;
  next: ListNode | null;
}

function buildList(values: number[]): ListNode | null {
  const dummy: ListNode = { val: 0, next: null };
  let tail = dummy;
  for (const v of values) {
    tail.next = { val: v, next: null };
    tail = tail.next;
  }
  return dummy.next;
}

function toArray(head: ListNode | null): number[] {
  const out: number[] = [];
  for (let node = head; node !== null; node = node.next) out.push(node.val);
  return out;
}

/** Reverse one full group of k nodes starting at `start`; returns the group's new head and tail. */
function reverseGroup(
  start: ListNode,
  k: number,
): { head: ListNode; tail: ListNode } {
  let prev: ListNode | null = null;
  let cur: ListNode | null = start;
  for (let i = 0; i < k; i++) {
    const next = cur!.next;
    cur!.next = prev;
    prev = cur;
    cur = next;
  }
  // prev is the group's new head, start is its (reversed) tail.
  return { head: prev!, tail: start };
}

function reverseKGroup(head: ListNode | null, k: number): ListNode | null {
  if (head === null || k <= 1) return head;

  const dummy: ListNode = { val: 0, next: head };
  let prevGroupTail: ListNode = dummy;

  for (;;) {
    // Probe: does a complete group of k nodes remain?
    let probe: ListNode | null = prevGroupTail.next;
    for (let i = 0; i < k; i++) {
      if (probe === null) return dummy.next;
      probe = probe.next;
    }

    const groupStart = prevGroupTail.next as ListNode;
    const rest = probe; // first node after the group (may be null)
    const { head: newHead, tail: newTail } = reverseGroup(groupStart, k);

    prevGroupTail.next = newHead;
    newTail.next = rest;
    prevGroupTail = newTail;
  }
}

export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { head?: unknown; k?: unknown };
  const rawHead = data.head;
  const values = Array.isArray(rawHead)
    ? rawHead.map((v) => Number(v))
    : typeof rawHead === 'number'
      ? [rawHead]
      : [];
  const kNum = Number(data.k);
  const k = Number.isFinite(kNum) ? Math.trunc(kNum as number) : 1;

  return toArray(reverseKGroup(buildList(values), k));
}
