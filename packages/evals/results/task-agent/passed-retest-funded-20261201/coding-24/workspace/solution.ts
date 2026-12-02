/**
 * 两两交换链表中的节点
 *
 * 评测入口：solve(input)，其中 input = { head: number[] }，
 * 数组表示链表。返回两两交换相邻节点后的值序列。
 * 奇数长度时保留最后一个元素。
 *
 * 实现上先由数组构造真实节点链，再通过调整 next 指针（而非交换节点值）
 * 完成两两交换，最后序列化回数组。
 */

interface ListNode {
  val: number;
  next: ListNode | null;
}

function buildList(values: number[]): ListNode | null {
  let head: ListNode | null = null;
  let tail: ListNode | null = null;
  for (const val of values) {
    const node: ListNode = { val, next: null };
    if (tail === null) {
      head = node;
    } else {
      tail.next = node;
    }
    tail = node;
  }
  return head;
}

function listToArray(head: ListNode | null): number[] {
  const out: number[] = [];
  let cur = head;
  while (cur !== null) {
    out.push(cur.val);
    cur = cur.next;
  }
  return out;
}

function swapPairs(head: ListNode | null): ListNode | null {
  const dummy: ListNode = { val: 0, next: head };
  let prev: ListNode = dummy;

  while (prev.next !== null && prev.next.next !== null) {
    const first = prev.next;
    const second = first.next as ListNode;

    // 调整指针：prev -> second -> first -> (second.next)
    first.next = second.next;
    second.next = first;
    prev.next = second;

    prev = first;
  }

  return dummy.next;
}

function extractHead(input: unknown): number[] {
  if (input === null || input === undefined) return [];
  if (Array.isArray(input)) return input as number[];
  if (typeof input === 'object') {
    const head = (input as { head?: unknown }).head;
    if (head === null || head === undefined) return [];
    if (Array.isArray(head)) return head as number[];
    throw new Error('solve: input.head must be an array of numbers');
  }
  throw new Error('solve: invalid input');
}

export function solve(input: unknown): unknown {
  const values = extractHead(input);
  if (values.length < 2) return values.slice();
  const swapped = swapPairs(buildList(values));
  return listToArray(swapped);
}
