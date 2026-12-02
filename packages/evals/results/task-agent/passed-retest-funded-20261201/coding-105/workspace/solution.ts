class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val: number, left: TreeNode | null = null, right: TreeNode | null = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

interface BuildInput {
  preorder: number[];
  inorder: number[];
}

function readNumberArray(value: unknown, field: string): number[] {
  if (!Array.isArray(value)) throw new Error(`Invalid input: ${field} must be an array`);
  return value.map((item, index) => {
    if (typeof item !== 'number' || Number.isNaN(item)) {
      throw new Error(`Invalid input: ${field}[${index}] must be a number`);
    }
    return item;
  });
}

function buildTree(preorder: number[], inorder: number[]): TreeNode | null {
  const inorderIndex = new Map<number, number>();
  for (let i = 0; i < inorder.length; i++) inorderIndex.set(inorder[i], i);

  let preIndex = 0;
  const build = (left: number, right: number): TreeNode | null => {
    if (left > right) return null;
    const rootVal = preorder[preIndex++];
    const root = new TreeNode(rootVal);
    const mid = inorderIndex.get(rootVal);
    if (mid !== undefined) {
      root.left = build(left, mid - 1);
      root.right = build(mid + 1, right);
    }
    return root;
  };

  return build(0, inorder.length - 1);
}

function toCompactLevelOrder(root: TreeNode | null): Array<number | null> {
  const result: Array<number | null> = [];
  if (root === null) return result;

  const queue: Array<TreeNode | null> = [root];
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++];
    if (node === null) {
      result.push(null);
      continue;
    }
    result.push(node.val);
    queue.push(node.left, node.right);
  }

  while (result.length > 0 && result[result.length - 1] === null) result.pop();
  return result;
}

export function solve(input: unknown): unknown {
  if (typeof input !== 'object' || input === null) throw new Error('Invalid input: expected object');
  const data = input as Partial<BuildInput>;
  const preorder = readNumberArray(data.preorder, 'preorder');
  const inorder = readNumberArray(data.inorder, 'inorder');
  if (preorder.length !== inorder.length) {
    throw new Error('Invalid input: preorder and inorder must have equal length');
  }
  return toCompactLevelOrder(buildTree(preorder, inorder));
}
