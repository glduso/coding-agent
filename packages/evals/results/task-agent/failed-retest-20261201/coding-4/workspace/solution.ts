/**
 * 寻找两个正序数组的中位数。
 *
 * 通过二分分割点把两个数组各切成左右两半，使左半部分元素个数恰好为
 * ceil((m + n) / 2)，并在满足「左半最大值 <= 右半最小值」时得到中位数。
 * 复杂度 O(log(min(m, n)))，空间 O(1)。
 */
export function solve(input: unknown): unknown {
	if (input === null || typeof input !== 'object') {
		throw new TypeError('solve(input) 需要一个包含 nums1、nums2 的对象');
	}
	const raw = input as { nums1?: unknown; nums2?: unknown };
	const nums1 = toSortedArray(raw.nums1, 'nums1');
	const nums2 = toSortedArray(raw.nums2, 'nums2');

	const m = nums1.length;
	const n = nums2.length;
	if (m + n === 0) {
		// 题面保证总长度大于零，这里只做防御性处理。
		return Number.NaN;
	}

	// 总取较短数组做二分，保证复杂度为 O(log(min(m, n)))。
	const short = m <= n ? nums1 : nums2;
	const long = m <= n ? nums2 : nums1;
	const shortLen = short.length;
	const longLen = long.length;

	// 左半部分需要容纳的元素个数（偶数时也向下取整为一半，奇数时多一个）。
	const halfLeft = Math.floor((shortLen + longLen + 1) / 2);

	let low = 0;
	let high = shortLen;
	while (low <= high) {
		// i 为短数组划分到左半部分的个数，j 为长数组划分到左半部分的个数。
		const i = (low + high) >> 1;
		const j = halfLeft - i;

		const leftShort = i === 0 ? -Infinity : short[i - 1];
		const rightShort = i === shortLen ? Infinity : short[i];
		const leftLong = j === 0 ? -Infinity : long[j - 1];
		const rightLong = j === longLen ? Infinity : long[j];

		if (leftShort <= rightLong && leftLong <= rightShort) {
			const leftMax = leftShort > leftLong ? leftShort : leftLong;
			if ((shortLen + longLen) % 2 === 1) return leftMax;
			const rightMin = rightShort < rightLong ? rightShort : rightLong;
			return (leftMax + rightMin) / 2;
		}
		if (leftShort > rightLong) {
			// 短数组左侧取的太多，需要往左收缩。
			high = i - 1;
		} else {
			// 长数组左侧取的太多（短数组取的太少），需要往右扩张。
			low = i + 1;
		}
	}

	// 输入不满足升序约束时才会走到这里，抛出明确错误而不是返回错误答案。
	throw new Error('nums1 与 nums2 必须为升序数组');
}

function toSortedArray(value: unknown, name: string): number[] {
	if (value === undefined || value === null) return [];
	if (!Array.isArray(value)) {
		throw new TypeError(`${name} 必须是数字数组`);
	}
	for (const item of value) {
		if (typeof item !== 'number' || Number.isNaN(item)) {
			throw new TypeError(`${name} 只能包含有效数字`);
		}
	}
	return value as number[];
}
