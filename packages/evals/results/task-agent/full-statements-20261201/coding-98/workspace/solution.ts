interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

/**
 * Decode a compact breadth-first array into a binary tree.
 * Child slots are consumed only for non-null parents.
 */
function buildTree(values: (number | null)[]): TreeNode | null {
  if (values.length === 0 || values[0] === null || values[0] === undefined) {
    return null;
  }

  const root: TreeNode = { val: values[0], left: null, right: null };
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;

  while (head < queue.length && i < values.length) {
    const node = queue[head++];

    // Left child slot
    if (i < values.length) {
      const lv = values[i++];
      if (lv !== null && lv !== undefined) {
        node.left = { val: lv, left: null, right: null };
        queue.push(node.left);
      }
    }

    // Right child slot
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

/**
 * Validate that the tree is a strict binary search tree using an
 * open interval (min, max). Duplicates are invalid because the
 * bounds are strict and every node value must lie strictly inside.
 */
function validate(
  node: TreeNode | null,
  min: number,
  max: number,
): boolean {
  if (node === null) return true;
  if (node.val <= min || node.val >= max) return false;
  return (
    validate(node.left, min, node.val) &&
    validate(node.right, node.val, max)
  );
}

export function solve(input: unknown): unknown {
  const data = input as { root?: (number | null)[] } | null;
  const values = data?.root ?? [];
  if (!Array.isArray(values)) return true;

  const root = buildTree(values);
  if (root === null) return true;

  // Values are bounded by [-2^31, 2^31 - 1]; use boundaries outside that range.
  return validate(root, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
}
