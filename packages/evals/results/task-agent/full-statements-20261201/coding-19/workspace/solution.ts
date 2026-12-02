/**
 * Remove Nth Node From End of List
 * https://leetcode.cn/problems/remove-nth-node-from-end-of-list/
 *
 * Runner adapter: input = { head: number[], n: number }, where `head` encodes a
 * singly linked list. Remove its nth node from the end and return the values of
 * the remaining nodes.
 */

class ListNode {
	val: number;
	next: ListNode | null;

	constructor(val = 0, next: ListNode | null = null) {
		this.val = val;
		this.next = next;
	}
}

function toNumberArray(value: unknown): number[] {
	if (value === null || value === undefined) return [];
	if (!Array.isArray(value)) throw new TypeError('head must be an array of numbers');
	return value.map((item) => {
		if (typeof item !== 'number' || !Number.isFinite(item)) {
			throw new TypeError('head must be an array of numbers');
		}
		return item;
	});
}

function buildList(values: number[]): ListNode | null {
	const dummy = new ListNode();
	let tail: ListNode = dummy;
	for (const value of values) {
		tail.next = new ListNode(value);
		tail = tail.next;
	}
	return dummy.next;
}

function listToArray(head: ListNode | null): number[] {
	const result: number[] = [];
	for (let node = head; node !== null; node = node.next) {
		result.push(node.val);
	}
	return result;
}

/**
 * One-pass removal with a dummy head and two pointers.
 * `fast` is advanced n+1 steps ahead of `slow`; when `fast` reaches the end,
 * `slow` sits right before the node to delete.
 */
function removeNthFromEnd(head: ListNode | null, n: number): ListNode | null {
	const dummy = new ListNode(0, head);
	let fast: ListNode | null = dummy;
	let slow: ListNode = dummy;

	for (let step = 0; step <= n; step++) {
		if (fast === null) throw new RangeError('n is larger than the list length');
		fast = fast.next;
	}

	while (fast !== null) {
		fast = fast.next;
		slow = slow.next as ListNode;
	}

	slow.next = slow.next === null ? null : slow.next.next;
	return dummy.next;
}

export function solve(input: unknown): unknown {
	const { head, n } = (input ?? {}) as { head?: unknown; n?: unknown };
	if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) {
		throw new RangeError('n must be a positive integer');
	}
	const values = toNumberArray(head);
	if (n > values.length) throw new RangeError('1 <= n <= list length');
	return listToArray(removeNthFromEnd(buildList(values), n));
}
