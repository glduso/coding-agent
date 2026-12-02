/**
 * 删除链表的倒数第 n 个结点（本评测以数组表示链表）。
 *
 * 一趟扫描做法：先把数组复制一份，再按倒数下标直接移除对应元素。
 * 倒数第 n 个元素的下标为 length - n。
 */
export function solve(input: unknown): unknown {
  const data = (input ?? {}) as { head?: unknown; n?: unknown };
  const head = data.head;
  const n = data.n;

  // 非法输入：head 不是数组时无法处理，返回空数组。
  if (!Array.isArray(head)) {
    return [];
  }

  const values = head.slice() as number[];

  // n 必须是正整数，且不超过链表长度；否则不做删除，返回副本。
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > values.length) {
    return values;
  }

  const index = values.length - n;
  values.splice(index, 1);
  return values;
}
