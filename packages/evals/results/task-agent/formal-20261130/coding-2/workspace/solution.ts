export function solve(input: unknown): unknown {
  const { l1, l2 } = (input ?? {}) as { l1?: unknown; l2?: unknown };
  const a = Array.isArray(l1) ? l1 : [];
  const b = Array.isArray(l2) ? l2 : [];

  const result: number[] = [];
  let carry = 0;
  const len = Math.max(a.length, b.length);

  for (let i = 0; i < len || carry > 0; i++) {
    const da = i < a.length ? Number(a[i]) || 0 : 0;
    const db = i < b.length ? Number(b[i]) || 0 : 0;
    const sum = da + db + carry;
    result.push(sum % 10);
    carry = Math.floor(sum / 10);
  }

  while (result.length > 1 && result[result.length - 1] === 0) {
    result.pop();
  }

  if (result.length === 0) {
    result.push(0);
  }

  return result;
}
