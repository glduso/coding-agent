interface Input {
  lists?: Array<Array<number | null> | null> | null;
}

/**
 * Merge k sorted lists into a single ascending array of values.
 *
 * Each element of `lists` encodes an ascending singly-linked list as a plain
 * array (the JSON adapter for the original "Merge k Sorted Lists" problem).
 * The result is a flat array of all values in ascending order.
 *
 * Strategy: k-way merge using a binary min-heap keyed by (value, listIndex),
 * giving O(N log k) time and O(k) auxiliary space (N = total values).
 */
export function solve(input: unknown): unknown {
  const data = (input ?? {}) as Input;
  const lists = Array.isArray(data.lists) ? data.lists : [];

  // Collect non-empty lists so empty sub-lists cost nothing.
  const queues: number[][] = [];
  for (const list of lists) {
    if (Array.isArray(list) && list.length > 0) {
      queues.push(list as number[]);
    }
  }

  const k = queues.length;
  if (k === 0) return [];
  if (k === 1) return queues[0].slice();

  const heap: Array<{ val: number; idx: number; pos: number }> = [];

  const isLess = (
    a: { val: number; idx: number },
    b: { val: number; idx: number },
  ): boolean => (a.val !== b.val ? a.val < b.val : a.idx < b.idx);

  const push = (node: { val: number; idx: number; pos: number }): void => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (isLess(heap[i], heap[parent])) {
        const tmp = heap[i];
        heap[i] = heap[parent];
        heap[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  };

  const pop = (): { val: number; idx: number; pos: number } => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && isLess(heap[left], heap[smallest])) {
          smallest = left;
        }
        if (right < heap.length && isLess(heap[right], heap[smallest])) {
          smallest = right;
        }
        if (smallest === i) break;
        const tmp = heap[i];
        heap[i] = heap[smallest];
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  for (let i = 0; i < k; i++) {
    push({ val: queues[i][0], idx: i, pos: 0 });
  }

  const merged: number[] = [];
  while (heap.length > 0) {
    const node = pop();
    merged.push(node.val);
    const nextPos = node.pos + 1;
    if (nextPos < queues[node.idx].length) {
      push({ val: queues[node.idx][nextPos], idx: node.idx, pos: nextPos });
    }
  }

  return merged;
}
