type Operation = ['add', number] | ['median'];

class MaxHeap {
  private data: number[] = [];

  get size(): number {
    return this.data.length;
  }

  top(): number {
    return this.data[0];
  }

  push(value: number): void {
    this.data.push(value);
    let i = this.data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent] >= this.data[i]) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  pop(): number {
    const top = this.data[0];
    const last = this.data.pop() as number;
    if (this.data.length > 0) {
      this.data[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let largest = i;
        if (left < this.data.length && this.data[left] > this.data[largest]) largest = left;
        if (right < this.data.length && this.data[right] > this.data[largest]) largest = right;
        if (largest === i) break;
        [this.data[largest], this.data[i]] = [this.data[i], this.data[largest]];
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

  top(): number {
    return this.data[0];
  }

  push(value: number): void {
    this.data.push(value);
    let i = this.data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent] <= this.data[i]) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  pop(): number {
    const top = this.data[0];
    const last = this.data.pop() as number;
    if (this.data.length > 0) {
      this.data[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.data.length && this.data[left] < this.data[smallest]) smallest = left;
        if (right < this.data.length && this.data[right] < this.data[smallest]) smallest = right;
        if (smallest === i) break;
        [this.data[smallest], this.data[i]] = [this.data[i], this.data[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

export function solve(input: unknown): unknown {
  const operations = (input as { operations?: unknown } | null | undefined)?.operations;
  if (!Array.isArray(operations)) return [];

  const lower = new MaxHeap();
  const upper = new MinHeap();
  const medians: number[] = [];

  const rebalance = (): void => {
    if (lower.size > upper.size + 1) {
      upper.push(lower.pop());
    } else if (upper.size > lower.size) {
      lower.push(upper.pop());
    }
    if (lower.size > 0 && upper.size > 0 && lower.top() > upper.top()) {
      const a = lower.pop();
      const b = upper.pop();
      lower.push(b);
      upper.push(a);
    }
  };

  for (const operation of operations as Operation[]) {
    if (!Array.isArray(operation)) continue;
    const [kind, value] = operation;
    if (kind === 'add') {
      if (typeof value !== 'number' || Number.isNaN(value)) continue;
      if (lower.size === 0 || value <= lower.top()) {
        lower.push(value);
      } else {
        upper.push(value);
      }
      rebalance();
    } else if (kind === 'median') {
      if (lower.size === 0) continue;
      if (lower.size === upper.size) {
        medians.push((lower.top() + upper.top()) / 2);
      } else {
        medians.push(lower.top());
      }
    }
  }

  return medians;
}
