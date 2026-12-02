class MinHeap {
  private heap: Array<{ value: number; listIndex: number }> = [];

  get size(): number {
    return this.heap.length;
  }

  push(node: { value: number; listIndex: number }): void {
    this.heap.push(node);
    let i = this.heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heap[parent].value <= this.heap[i].value) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): { value: number; listIndex: number } | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      let i = 0;
      const n = this.heap.length;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < n && this.heap[left].value < this.heap[smallest].value) smallest = left;
        if (right < n && this.heap[right].value < this.heap[smallest].value) smallest = right;
        if (smallest === i) break;
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    const tmp = this.heap[a];
    this.heap[a] = this.heap[b];
    this.heap[b] = tmp;
  }
}

export function solve(input: unknown): unknown {
  const lists = (input as { lists?: unknown } | null | undefined)?.lists;
  if (!Array.isArray(lists) || lists.length === 0) return [];

  // 每个元素表示一条升序链表（以数组形式给出）
  const chains: number[][] = lists
    .filter((chain): chain is unknown[] => Array.isArray(chain))
    .map((chain) => chain.filter((v): v is number => typeof v === 'number'));

  const heap = new MinHeap();
  const positions = new Array<number>(chains.length).fill(0);

  for (let i = 0; i < chains.length; i++) {
    if (chains[i].length > 0) heap.push({ value: chains[i][0], listIndex: i });
  }

  const result: number[] = [];
  while (heap.size > 0) {
    const node = heap.pop()!;
    result.push(node.value);
    const listIndex = node.listIndex;
    positions[listIndex] += 1;
    const nextPos = positions[listIndex];
    if (nextPos < chains[listIndex].length) {
      heap.push({ value: chains[listIndex][nextPos], listIndex });
    }
  }

  return result;
}
