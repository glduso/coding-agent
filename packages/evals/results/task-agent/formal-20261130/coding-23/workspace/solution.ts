type Input = { lists?: unknown };

/**
 * Merge k sorted lists.
 *
 * Each input list is represented as an array of numbers in ascending order
 * (it encodes a linked list). Returns every value from all lists in a single
 * ascending-sorted array. An empty `lists` array, or lists containing empty
 * arrays, are handled and contribute nothing.
 */
export function solve(input: unknown): unknown {
  const source = (input ?? {}) as Input;
  const raw = Array.isArray(source.lists) ? source.lists : [];

  const lists: number[][] = [];
  for (const candidate of raw) {
    if (!Array.isArray(candidate)) continue;
    const values: number[] = [];
    for (const value of candidate) {
      if (typeof value === 'number' && !Number.isNaN(value)) values.push(value);
    }
    // Defensive: honor "ascending linked list" contract even if unsorted input.
    values.sort((a, b) => a - b);
    lists.push(values);
  }

  if (lists.length === 0) return [];

  // K-way merge using a binary min-heap of (value, listIndex, elemIndex).
  type Node = { value: number; list: number; index: number };
  const heap: Node[] = [];

  const less = (a: Node, b: Node): boolean =>
    a.value !== b.value
      ? a.value < b.value
      : a.list !== b.list
        ? a.list < b.list
        : a.index < b.index;

  const push = (node: Node): void => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (less(heap[i], heap[parent])) {
        [heap[i], heap[parent]] = [heap[parent], heap[i]];
        i = parent;
      } else break;
    }
  };

  const pop = (): Node | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop() as Node;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && less(heap[left], heap[smallest])) smallest = left;
        if (right < heap.length && less(heap[right], heap[smallest])) smallest = right;
        if (smallest === i) break;
        [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
        i = smallest;
      }
    }
    return top;
  };

  for (let i = 0; i < lists.length; i++) {
    if (lists[i].length > 0) push({ value: lists[i][0], list: i, index: 0 });
  }

  const merged: number[] = [];
  let current = pop();
  while (current) {
    merged.push(current.value);
    const next = current.index + 1;
    const list = lists[current.list];
    if (next < list.length) push({ value: list[next], list: current.list, index: next });
    current = pop();
  }

  return merged;
}
