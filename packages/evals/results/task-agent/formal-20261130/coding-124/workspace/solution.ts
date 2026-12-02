interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

/**
 * Binary Tree Maximum Path Sum
 *
 * `input.root` is a nonempty compact breadth-first array; `null` marks a
 * missing node. Children of the node at index `i` live at `2i+1` and `2i+2`,
 * but only if the parent actually exists (compacting means array positions
 * alone do not imply presence).
 */
function buildTree(values: readonly (number | null)[]): TreeNode | null {
  if (values.length === 0 || values[0] === null || values[0] === undefined) {
    return null;
  }

  const root: TreeNode = { val: values[0], left: null, right: null };
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;

  while (head < queue.length && i < values.length) {
    const node = queue[head++];

    const leftVal = values[i++];
    if (leftVal !== null && leftVal !== undefined) {
      node.left = { val: leftVal, left: null, right: null };
      queue.push(node.left);
    }

    if (i >= values.length) break;

    const rightVal = values[i++];
    if (rightVal !== null && rightVal !== undefined) {
      node.right = { val: rightVal, left: null, right: null };
      queue.push(node.right);
    }
  }

  return root;
}

function maxPathSum(root: TreeNode | null): number {
  if (root === null) return 0;

  let best = -Infinity;

  // Returns the maximum downward gain starting at `node` (must include `node`).
  const gain = (node: TreeNode | null): number => {
    if (node === null) return 0;

    const leftGain = Math.max(0, gain(node.left));
    const rightGain = Math.max(0, gain(node.right));

    // Best complete path passing through this node as its highest point.
    const throughNode = node.val + leftGain + rightGain;
    if (throughNode > best) best = throughNode;

    // Extending upward may only use one branch.
    return node.val + Math.max(leftGain, rightGain);
  };

  gain(root);
  return best;
}

export function solve(input: unknown): unknown {
  const data = input as { root?: (number | null)[] } | null | undefined;
  const values = data?.root;

  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('solve: input.root must be a nonempty array');
  }

  return maxPathSum(buildTree(values));
}
