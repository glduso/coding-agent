/**
 * 无重复字符的最长子串
 * 滑动窗口 + 字符上次出现位置表（ASCII 常量空间）。
 * 时间复杂度 O(n)，空间复杂度 O(1)（128 个 ASCII 槽位）。
 */
function lengthOfLongestSubstring(s: string): number {
	const n = s.length;
	if (n === 0) return 0;

	// 每个 ASCII 字符上一次出现的位置，-1 表示未出现
	const lastIndex = new Int32Array(128).fill(-1);
	let left = 0;
	let best = 0;

	for (let right = 0; right < n; right++) {
		const code = s.charCodeAt(right);
		// 仅跟踪 ASCII 范围内的字符；非 ASCII 字符不参与重复判定
		if (code < 128) {
			const prev = lastIndex[code];
			if (prev >= left) {
				left = prev + 1;
			}
			lastIndex[code] = right;
		}
		const windowLength = right - left + 1;
		if (windowLength > best) best = windowLength;
	}

	return best;
}

export function solve(input: unknown): unknown {
	if (input === null || typeof input !== 'object') return 0;
	const s = (input as { s?: unknown }).s;
	if (typeof s !== 'string') return 0;
	return lengthOfLongestSubstring(s);
}
