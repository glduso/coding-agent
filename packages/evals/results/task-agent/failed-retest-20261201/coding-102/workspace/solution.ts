interface TreeNode {
	val: number;
	left: TreeNode | null;
	right: TreeNode | null;
}

function buildTree(compact: Array<number | null>): TreeNode | null {
	if (!Array.isArray(compact) || compact.length === 0) return null;
	const head: number | null | undefined = compact[0];
	if (head === null || head === undefined) return null;

	const root: TreeNode = { val: head, left: null, right: null };
	const queue: TreeNode[] = [root];
	let index = 1;

	while (queue.length > 0 && index < compact.length) {
		const parent = queue.shift() as TreeNode;

		const leftValue = compact[index];
		index += 1;
		if (leftValue !== null && leftValue !== undefined) {
			const leftNode: TreeNode = { val: leftValue, left: null, right: null };
			parent.left = leftNode;
			queue.push(leftNode);
		}

		if (index >= compact.length) break;
		const rightValue = compact[index];
		index += 1;
		if (rightValue !== null && rightValue !== undefined) {
			const rightNode: TreeNode = { val: rightValue, left: null, right: null };
			parent.right = rightNode;
			queue.push(rightNode);
		}
	}

	return root;
}

export function solve(input: unknown): number[][] {
	const data = (input ?? {}) as { root?: Array<number | null> | null };
	const root = buildTree(data.root ?? []);
	if (root === null) return [];

	const result: number[][] = [];
	let level: TreeNode[] = [root];

	while (level.length > 0) {
		const values: number[] = [];
		const next: TreeNode[] = [];
		for (const node of level) {
			values.push(node.val);
			if (node.left !== null) next.push(node.left);
			if (node.right !== null) next.push(node.right);
		}
		result.push(values);
		level = next;
	}

	return result;
}
