interface TreeNode {
  value: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

function toNumberArray(value: unknown, field: string): number[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected "${field}" to be an array`);
  }
  return value.map((entry) => {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) {
      throw new Error(`Expected "${field}" to contain only finite numbers`);
    }
    return entry;
  });
}

/**
 * Rebuild a binary tree whose nodes carry unique values from preorder + inorder
 * traversal listings. An index map over the inorder list keeps every root lookup
 * O(1), so the whole reconstruction is O(n).
 */
function buildTree(
  preorder: number[],
  inorder: number[],
  inorderIndex: Map<number, number>,
  limits: { preorderCursor: number },
  inorderBounds: { start: number; end: number },
): TreeNode | null {
  if (inorderBounds.start > inorderBounds.end) {
    return null;
  }
  const rootValue = preorder[limits.preorderCursor];
  limits.preorderCursor += 1;

  const rootInorderPosition = inorderIndex.get(rootValue);
  if (rootInorderPosition === undefined) {
    throw new Error(`Value ${rootValue} is missing from the inorder traversal`);
  }

  const node: TreeNode = { value: rootValue, left: null, right: null };
  node.left = buildTree(
    preorder,
    inorder,
    inorderIndex,
    limits,
    { start: inorderBounds.start, end: rootInorderPosition - 1 },
  );
  node.right = buildTree(
    preorder,
    inorder,
    inorderIndex,
    limits,
    { start: rootInorderPosition + 1, end: inorderBounds.end },
  );
  return node;
}

/**
 * Level-order (breadth-first) encoding where absent children are written as
 * null placeholders and the trailing run of nulls is dropped.
 */
function toCompactBreadthFirst(root: TreeNode | null): (number | null)[] {
  if (root === null) {
    return [];
  }
  const encoded: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    if (current === null) {
      encoded.push(null);
      continue;
    }
    encoded.push(current.value);
    queue.push(current.left, current.right);
  }

  while (encoded.length > 0 && encoded[encoded.length - 1] === null) {
    encoded.pop();
  }
  return encoded;
}

export function solve(input: unknown): unknown {
  const payload = (input ?? {}) as Record<string, unknown>;
  const preorder = toNumberArray(payload.preorder, 'preorder');
  const inorder = toNumberArray(payload.inorder, 'inorder');

  if (preorder.length !== inorder.length) {
    throw new Error('preorder and inorder must have the same length');
  }
  if (preorder.length === 0) {
    return [];
  }

  const inorderIndex = new Map<number, number>();
  for (let position = 0; position < inorder.length; position += 1) {
    inorderIndex.set(inorder[position], position);
  }

  const root = buildTree(
    preorder,
    inorder,
    inorderIndex,
    { preorderCursor: 0 },
    { start: 0, end: inorder.length - 1 },
  );

  return toCompactBreadthFirst(root);
}
