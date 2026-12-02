interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number');
}

function buildTree(preorder: number[], inorder: number[]): TreeNode | null {
  const n = preorder.length;
  if (n === 0) return null;

  // value -> position in inorder guarantees O(1) root splitting.
  const inorderIndex = new Map<number, number>();
  for (let i = 0; i < n; i++) inorderIndex.set(inorder[i], i);

  let prePos = 0;

  const build = (inLeft: number, inRight: number): TreeNode | null => {
    if (inLeft > inRight || prePos >= n) return null;
    const val = preorder[prePos++];
    const mid = inorderIndex.get(val);
    if (mid === undefined || mid < inLeft || mid > inRight) return null;
    const node: TreeNode = { val, left: null, right: null };
    node.left = build(inLeft, mid - 1);
    node.right = build(mid + 1, inRight);
    return node;
  };

  return build(0, n - 1);
}

function toCompactBfs(root: TreeNode | null): (number | null)[] {
  if (root === null) return [];
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node === null) {
      out.push(null);
      continue;
    }
    out.push(node.val);
    queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('solve(input) expects an object {preorder, inorder}');
  }
  const { preorder, inorder } = input as { preorder?: unknown; inorder?: unknown };
  if (!isNumberArray(preorder) || !isNumberArray(inorder)) {
    throw new TypeError('preorder and inorder must be number arrays');
  }
  if (preorder.length !== inorder.length) {
    throw new TypeError('preorder and inorder must have equal length');
  }
  return toCompactBfs(buildTree(preorder, inorder));
}
