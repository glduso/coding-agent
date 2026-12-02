/**
 * Add Two Numbers (LeetCode 2) — runner adapter.
 *
 * Runner interface: input = { l1: number[], l2: number[] }, where each array
 * encodes a non-negative integer as least-significant-first decimal digits.
 * Returns the sum in the same representation (no high-order leading zeros,
 * except the single digit [0] for zero).
 *
 * The original problem operates on singly linked lists whose digits are stored
 * in reverse order. Here the arrays are converted into equivalent ListNode-style
 * chains, the addition is performed exactly like the linked-list solution
 * (digit-by-digit with carry propagation), and the resulting chain is
 * serialized back to an array.
 */

class ListNode {
  val: number;
  next: ListNode | null;

  constructor(val?: number, next?: ListNode | null) {
    this.val = val === undefined ? 0 : val;
    this.next = next === undefined ? null : next;
  }
}

function buildList(digits: number[]): ListNode | null {
  let head: ListNode | null = null;
  let tail: ListNode | null = null;
  for (const digit of digits) {
    const node = new ListNode(digit, null);
    if (head === null) {
      head = node;
      tail = node;
    } else {
      (tail as ListNode).next = node;
      tail = node;
    }
  }
  return head;
}

function toDigits(head: ListNode | null): number[] {
  const digits: number[] = [];
  for (let node = head; node !== null; node = node.next) {
    digits.push(node.val);
  }
  return digits;
}

/** Core algorithm: add two reversed-digit linked lists. */
function addTwoNumbers(l1: ListNode | null, l2: ListNode | null): ListNode | null {
  const dummy = new ListNode(0);
  let tail: ListNode = dummy;
  let p: ListNode | null = l1;
  let q: ListNode | null = l2;
  let carry = 0;

  while (p !== null || q !== null || carry !== 0) {
    const x = p !== null ? p.val : 0;
    const y = q !== null ? q.val : 0;
    const sum = x + y + carry;

    carry = sum >= 10 ? 1 : 0;
    tail.next = new ListNode(sum % 10);
    tail = tail.next;

    if (p !== null) p = p.next;
    if (q !== null) q = q.next;
  }

  return dummy.next;
}

function readDigits(value: unknown, name: string): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError(`solve: "${name}" must be a non-empty array of digits`);
  }
  const digits: number[] = [];
  for (const raw of value) {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 9) {
      throw new TypeError(`solve: "${name}" must contain integer digits 0..9`);
    }
    digits.push(raw);
  }
  return digits;
}

function stripHighZeros(digits: number[]): number[] {
  let end = digits.length;
  while (end > 1 && digits[end - 1] === 0) end--;
  return digits.slice(0, end);
}

export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('solve: input must be an object like { l1: number[], l2: number[] }');
  }
  const { l1, l2 } = input as { l1?: unknown; l2?: unknown };

  const listA = buildList(stripHighZeros(readDigits(l1, 'l1')));
  const listB = buildList(stripHighZeros(readDigits(l2, 'l2')));

  const result = addTwoNumbers(listA, listB);
  const digits = toDigits(result);

  return digits.length === 0 ? [0] : stripHighZeros(digits);
}
