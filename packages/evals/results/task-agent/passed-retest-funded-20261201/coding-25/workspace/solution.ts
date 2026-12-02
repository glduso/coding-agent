type Node = { val: number; next: Node | null };

function buildList(values: number[]): Node | null {
  let head: Node | null = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = { val: values[i], next: head };
  }
  return head;
}

function toArray(head: Node | null): number[] {
  const result: number[] = [];
  let cur = head;
  while (cur) {
    result.push(cur.val);
    cur = cur.next;
  }
  return result;
}

// 原地翻转 [start, end] 之间的节点（含 end），返回新的这段头节点
function reverseSegment(start: Node, end: Node): Node {
  let prev: Node | null = null;
  let cur: Node | null = start;
  const stop = end.next;
  while (cur !== stop) {
    const next: Node | null = cur!.next;
    cur!.next = prev;
    prev = cur;
    cur = next;
  }
  return prev as Node;
}

export function solve(input: unknown): unknown {
  const { head, k } = (input ?? {}) as { head?: number[]; k?: number };
  const values = Array.isArray(head) ? head.map(Number) : [];
  const groupSize = Math.trunc(Number(k));

  if (values.length === 0) return [];
  if (!Number.isFinite(groupSize) || groupSize <= 1) return values.slice();

  const dummy: Node = { val: 0, next: buildList(values) };
  let prevTail: Node = dummy;

  while (true) {
    // 找到本组的第 k 个节点
    let end: Node | null = prevTail;
    for (let i = 0; i < groupSize; i++) {
      end = end!.next;
      if (!end) return toArray(dummy.next);
    }
    const groupStart = prevTail.next as Node;
    const nextGroup = end!.next;
    const newHead = reverseSegment(groupStart, end!);
    prevTail.next = newHead;
    groupStart.next = nextGroup;
    prevTail = groupStart;
  }
}
