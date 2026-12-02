/**
 * Find Median from Data Stream (LeetCode 295)
 *
 * Runner adapter: solve(input) where
 *   input = { operations: (['add', number] | ['median'])[] }
 * Returns the list of median answers in query order.
 *
 * Implementation: two binary heaps (max-heap for the lower half,
 * min-heap for the upper half) kept size-balanced so that the median
 * is available in O(1) time after each insertion (O(log n) per add).
 */

class MaxHeap {
  private data: number[] = [];

  get size(): number {
    return this.data.length;
  }

  peek(): number {
    return this.data[0];
  }

  push(value: number): void {
    const data = this.data;
    data.push(value);
    let i = data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (data[parent] >= data[i]) break;
      [data[parent], data[i]] = [data[i], data[parent]];
      i = parent;
    }
  }

  pop(): number {
    const data = this.data;
    const top = data[0];
    const last = data.pop() as number;
    if (data.length > 0) {
      data[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let largest = i;
        if (left < data.length && data[left] > data[largest]) largest = left;
        if (right < data.length && data[right] > data[largest]) largest = right;
        if (largest === i) break;
        [data[largest], data[i]] = [data[i], data[largest]];
        i = largest;
      }
    }
    return top;
  }
}

class MinHeap {
  private data: number[] = [];

  get size(): number {
    return this.data.length;
  }

  peek(): number {
    return this.data[0];
  }

  push(value: number): void {
    const data = this.data;
    data.push(value);
    let i = data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (data[parent] <= data[i]) break;
      [data[parent], data[i]] = [data[i], data[parent]];
      i = parent;
    }
  }

  pop(): number {
    const data = this.data;
    const top = data[0];
    const last = data.pop() as number;
    if (data.length > 0) {
      data[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < data.length && data[left] < data[smallest]) smallest = left;
        if (right < data.length && data[right] < data[smallest]) smallest = right;
        if (smallest === i) break;
        [data[smallest], data[i]] = [data[i], data[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

class MedianFinder {
  // lower: max-heap holding the smaller half (at most one extra element)
  private lower = new MaxHeap();
  // upper: min-heap holding the larger half
  private upper = new MinHeap();

  addNum(num: number): void {
    if (this.lower.size === 0 || num <= this.lower.peek()) {
      this.lower.push(num);
    } else {
      this.upper.push(num);
    }

    // Rebalance: lower may exceed upper by at most one element.
    if (this.lower.size > this.upper.size + 1) {
      this.upper.push(this.lower.pop());
    } else if (this.upper.size > this.lower.size) {
      this.lower.push(this.upper.pop());
    }
  }

  findMedian(): number {
    if (this.lower.size > this.upper.size) return this.lower.peek();
    return (this.lower.peek() + this.upper.peek()) / 2;
  }
}

type Operation = readonly [string, ...unknown[]];

function isOperationArray(value: unknown): value is Operation[] {
  return Array.isArray(value);
}

export function solve(input: unknown): unknown {
  const operationsInput = (input as { operations?: unknown } | null | undefined)?.operations;
  if (!isOperationArray(operationsInput)) {
    throw new Error('Expected input.operations to be an array of operations');
  }

  const finder = new MedianFinder();
  const answers: number[] = [];

  for (const operation of operationsInput) {
    if (!Array.isArray(operation) || operation.length === 0) {
      throw new Error(`Invalid operation: ${JSON.stringify(operation)}`);
    }
    const name = operation[0];
    if (name === 'add') {
      const num = operation[1];
      if (typeof num !== 'number' || !Number.isFinite(num)) {
        throw new Error(`Invalid addNum argument: ${JSON.stringify(num)}`);
      }
      finder.addNum(num);
    } else if (name === 'median') {
      answers.push(finder.findMedian());
    } else {
      throw new Error(`Unknown operation: ${JSON.stringify(name)}`);
    }
  }

  return answers;
}
