/**
 * 盛最多水的容器 (Container With Most Water)
 *
 * 双指针法：左右指针从两端向中间收敛，每次用较矮的一侧计算容积，
 * 然后移动较矮的那一侧（因为移动较高一侧不可能得到更大的容积）。
 * 时间复杂度 O(n)，空间复杂度 O(1)。
 */
export function solve(input: unknown): unknown {
	const data = input as { height?: unknown } | null | undefined;
	const raw = data?.height;

	if (!Array.isArray(raw)) {
		return 0;
	}

	const height = raw as number[];
	const n = height.length;

	if (n < 2) {
		return 0;
	}

	let left = 0;
	let right = n - 1;
	let best = 0;

	while (left < right) {
		const leftHeight = height[left] as number;
		const rightHeight = height[right] as number;
		const width = right - left;
		const area = (leftHeight < rightHeight ? leftHeight : rightHeight) * width;

		if (area > best) {
			best = area;
		}

		if (leftHeight < rightHeight) {
			left++;
		} else {
			right--;
		}
	}

	return best;
}
