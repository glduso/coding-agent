type Input = { l1: number[]; l2: number[] };

function toDigits(value: unknown): number[] {
  if (!Array.isArray(value)) throw new TypeError('expected an array of digits');
  return value.map((d) => {
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 9) {
      throw new TypeError('digit must be an integer in [0, 9]');
    }
    return d;
  });
}

function normalize(digits: number[]): number[] {
  let end = digits.length;
  while (end > 1 && digits[end - 1] === 0) end--;
  const result = digits.slice(0, end);
  return result.length > 0 ? result : [0];
}

function addTwoNumbers(l1: number[], l2: number[]): number[] {
  const result: number[] = [];
  let carry = 0;
  const length = Math.max(l1.length, l2.length);
  for (let i = 0; i < length || carry > 0; i++) {
    const a = i < l1.length ? l1[i] : 0;
    const b = i < l2.length ? l2[i] : 0;
    const sum = a + b + carry;
    result.push(sum % 10);
    carry = sum >= 10 ? 1 : 0;
  }
  return normalize(result);
}

export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('input must be an object with l1 and l2');
  }
  const { l1, l2 } = input as Partial<Input>;
  return addTwoNumbers(toDigits(l1), toDigits(l2));
}
