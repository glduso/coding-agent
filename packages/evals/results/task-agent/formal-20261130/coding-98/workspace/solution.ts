interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

/**
 * Decode a compact breadth-first tree encoding into a binary tree.
 * Child slots are only consumed for non-null parents.
 */
function decodeTree(values: (number | null)[]): TreeNode | null {
  if (values.length === 0) return null;
  const first = values[0];
  if (first === null || first === undefined) return null;

  const root: TreeNode = { val: first, left: null, right: null };
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;

  while (head < queue.length && i < values.length) {
    const node = queue[head++];

    // left child
    if (i < values.length) {
      const lv = values[i++];
      if (lv !== null && lv !== undefined) {
        node.left = { val: lv, left: null, right: null };
        queue.push(node.left);
      }
    }

    // right child
    if (i < values.length) {
      const rv = values[i++];
      if (rv !== null && rv !== undefined) {
        node.right = { val: rv, left: null, right: null };
        queue.push(node.right);
      }
    }
  }

  return root;
}

/** Strict BST check: every node value must lie inside the open (low, high) bounds. */
function isValidBst(node: TreeNode | null, low: number | null, high: number | null): boolean {
  if (node === null) return true;
  const v = node.val;
  if (low !== null && v <= low) return false;
  if (high !== null && v >= high) return false;
  return isValidBst(node.left, low, v) && isValidBst(node.right, v, high);
}

export function solve(input: unknown): unknown {
  const record = (input ?? {}) as { root?: unknown };
  const raw = record.root;

  let values: (number | null)[];
  if (Array.isArray(raw)) {
    values = raw.map((v) => (v === null || v === undefined ? null : Number(v)));
  } else if (raw === null || raw === undefined) {
    values = [];
  } else {
    values = [];
  }

  const root = decodeTree(values);
  return isValidBst(root, null, null);
}
