/**
 * 最长连续序列（LeetCode 128）
 *
 * 给定未排序的整数数组 nums，返回数字连续的最长序列长度（不要求原数组下标连续）。
 * 时间复杂度 O(n)：每个元素最多被访问常数次。
 */
export function solve(input: unknown): unknown {
	const nums = (input as { nums?: unknown } | null | undefined)?.nums;
	if (!Array.isArray(nums) || nums.length === 0) return 0;

	const set = new Set<number>();
	for (const n of nums) {
		if (typeof n === 'number' && !Number.isNaN(n)) set.add(n);
	}
	if (set.size === 0) return 0;

	let longest = 0;
	for (const value of set) {
		// 只从序列起点（不存在 value - 1）开始扩展
		if (set.has(value - 1)) continue;
		let current = value;
		let length = 1;
		while (set.has(current + 1)) {
			current += 1;
			length += 1;
		}
		if (length > longest) longest = length;
	}
	return longest;
}
