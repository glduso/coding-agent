/**
 * 验证二叉搜索树（LeetCode 98）
 *
 * 输入：input.root 为紧凑层序数组编码，null 表示空指针；
 *       仅非空父节点消费两个子节点槽位。
 * 输出：是否为严格二叉搜索树（不允许重复值）。
 */

type TreeNode = {
	val: number;
	left: TreeNode | null;
	right: TreeNode | null;
};

/** 由紧凑层序数组重建二叉树 */
function buildTree(values: readonly (number | null)[]): TreeNode | null {
	if (values.length === 0) return null;
	const first = values[0];
	if (first === null || first === undefined) return null;

	const root: TreeNode = { val: first, left: null, right: null };
	const queue: TreeNode[] = [root];
	let i = 1;

	while (i < values.length && queue.length > 0) {
		const node = queue.shift() as TreeNode;

		// 左子节点槽位
		if (i < values.length) {
			const leftVal = values[i++];
			if (leftVal !== null && leftVal !== undefined) {
				const left: TreeNode = { val: leftVal, left: null, right: null };
				node.left = left;
				queue.push(left);
			}
		}

		// 右子节点槽位
		if (i < values.length) {
			const rightVal = values[i++];
			if (rightVal !== null && rightVal !== undefined) {
				const right: TreeNode = { val: rightVal, left: null, right: null };
				node.right = right;
				queue.push(right);
			}
		}
	}

	return root;
}

/** 用 (min, max) 开区间做中序遍历式校验，重复值即失败 */
function isValidBST(root: TreeNode | null): boolean {
	const stack: Array<{ node: TreeNode; min: number; max: number }> = [];
	if (root !== null) stack.push({ node: root, min: -Infinity, max: Infinity });

	while (stack.length > 0) {
		const { node, min, max } = stack.pop() as {
			node: TreeNode;
			min: number;
			max: number;
		};

		if (node.val <= min || node.val >= max) return false;

		if (node.left !== null) stack.push({ node: node.left, min, max: node.val });
		if (node.right !== null) stack.push({ node: node.right, min: node.val, max });
	}

	return true;
}

export function solve(input: unknown): unknown {
	const data = (input ?? {}) as { root?: unknown };
	const raw = data.root;
	const values: (number | null)[] = Array.isArray(raw)
		? raw.map((value) => (value === null || value === undefined ? null : Number(value)))
		: [];
	return isValidBST(buildTree(values));
}
