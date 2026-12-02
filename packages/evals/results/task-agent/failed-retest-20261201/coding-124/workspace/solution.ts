/**
 * 二叉树中的最大路径和
 *
 * 输入 input.root 为紧凑层序编码的 (number|null)[]
 * （非空节点按层序排列，null 表示空位且不展开其子节点）。
 * 返回任意两节点之间非空简单路径的最大和，路径不必经过根节点。
 */

interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

/** 由紧凑层序数组重建二叉树 */
function buildTree(values: (number | null)[]): TreeNode | null {
  if (values.length === 0 || values[0] === null || values[0] === undefined) {
    return null;
  }
  const root: TreeNode = { val: values[0], left: null, right: null };
  // 队列中只保存真实节点，null 不展开子节点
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

/**
 * 后序遍历求最大路径和。
 * 为避免 3*10^4 深链导致递归栈溢出，这里使用显式栈做迭代后序遍历。
 * 对每个节点记录其对父节点的最大单侧贡献 gain = val + max(0, leftGain, rightGain)。
 */
function maxPathSum(root: TreeNode | null): number {
  if (root === null) return 0;

  let best = -Infinity;
  const gain = new Map<TreeNode, number>();
  const stack: TreeNode[] = [root];
  const visited = new Set<TreeNode>();

  while (stack.length > 0) {
    const node = stack[stack.length - 1];
    if (!visited.has(node)) {
      visited.add(node);
      if (node.right) stack.push(node.right);
      if (node.left) stack.push(node.left);
      continue;
    }

    stack.pop();
    const leftGain = node.left ? Math.max(0, gain.get(node.left) as number) : 0;
    const rightGain = node.right ? Math.max(0, gain.get(node.right) as number) : 0;

    // 经过当前节点的“转折”路径
    const throughNode = node.val + leftGain + rightGain;
    if (throughNode > best) best = throughNode;

    // 向上返回的单侧贡献
    gain.set(node, node.val + Math.max(leftGain, rightGain));
  }

  return best;
}

export function solve(input: unknown): unknown {
  const data = input as { root?: (number | null)[] | null } | null | undefined;
  const raw = data?.root ?? [];

  if (!Array.isArray(raw) || raw.length === 0 || raw[0] === null || raw[0] === undefined) {
    // 依题意树中至少有一个节点；空输入时返回 0 作为安全兜底
    return 0;
  }

  return maxPathSum(buildTree(raw));
}
