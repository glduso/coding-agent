type SearchInput = {
	matrix: number[][];
	target: number;
};

/**
 * 搜索二维矩阵 II：每行从左到右升序，每列从上到下升序。
 * 从右上角出发的阶梯搜索，时间复杂度 O(m + n)。
 */
export function solve(input: unknown): unknown {
	const { matrix, target } = input as SearchInput;
	if (!Array.isArray(matrix) || matrix.length === 0) return false;

	let row = 0;
	let col = matrix[0].length - 1;

	while (row < matrix.length && col >= 0) {
		const current = matrix[row][col];
		if (current === target) return true;
		if (current < target) {
			// 当前行左侧元素都更小，排除当前行
			row++;
		} else {
			// 当前列下方元素都更大，排除当前列
			col--;
		}
	}

	return false;
}
