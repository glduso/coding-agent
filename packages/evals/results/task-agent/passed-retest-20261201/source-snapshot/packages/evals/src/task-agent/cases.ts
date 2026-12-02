/** Fixed Hot100 cohort and independently authored local acceptance cases; never official LeetCode verdicts. */
import metadata from "../../fixtures/task-agent/hot100.json" with { type: "json" };

export type Value = null | boolean | number | string | Value[] | { [key: string]: Value };
export interface Example {
	input: Value;
	expected: Value;
}
export interface CodingCase {
	id: number;
	title: string;
	difficulty: string;
	url: string;
	contract: string;
	normalization: "exact" | "outer-set" | "nested-sets";
	examples: Example[];
}
const t = (input: Value, expected: Value): Example => ({ input, expected });
function problem(
	id: number,
	contract: string,
	examples: Example[],
	normalization: CodingCase["normalization"] = "exact",
): CodingCase {
	const info = metadata.problems.find((entry) => entry.id === id);
	if (!info) throw new Error(`Problem ${id} is absent from the frozen official cohort`);
	return {
		id,
		title: info.titleZh || info.title,
		difficulty: info.difficulty,
		url: info.url,
		contract,
		examples,
		normalization,
	};
}

/** First two examples are public; remaining cases stay outside the model workspace. */
export const codingCases: CodingCase[] = [
	problem(
		49,
		"input={strs:string[]}；返回字母异位词分组。分组顺序和组内单词顺序均不限。",
		[
			t({ strs: ["ab", "ba", "cat", "tac", "z"] }, [["ab", "ba"], ["cat", "tac"], ["z"]]),
			t({ strs: [""] }, [[""]]),
			t({ strs: ["a"] }, [["a"]]),
			t({ strs: ["a", "a", "b"] }, [["a", "a"], ["b"]]),
			t({ strs: ["abc", "ac", "bca", "ca"] }, [
				["abc", "bca"],
				["ac", "ca"],
			]),
		],
		"nested-sets",
	),
	problem(128, "input={nums:number[]}；返回最长连续数值序列的长度，重复值不增加长度。", [
		t({ nums: [8, 1, 3, 2, 10] }, 3),
		t({ nums: [] }, 0),
		t({ nums: [1, 1, 2] }, 2),
		t({ nums: [-2, -1, 0, 2] }, 3),
		t({ nums: [7] }, 1),
		t({ nums: [2, 0, 1, 4, 3, 3] }, 5),
	]),
	problem(11, "input={height:number[]}；返回两条竖线之间的最大容积，相邻下标间距为 1。", [
		t({ height: [2, 5, 3, 4] }, 8),
		t({ height: [1, 1] }, 1),
		t({ height: [0, 0, 0] }, 0),
		t({ height: [4, 3, 2, 1, 4] }, 16),
		t({ height: [1, 2, 1] }, 2),
		t({ height: Array(20000).fill(1) }, 19999),
	]),
	problem(
		15,
		"input={nums:number[]}；返回所有和为零的不重复数值三元组。三元组内及结果顺序均不限。",
		[
			t({ nums: [-2, 0, 1, 1, 2] }, [
				[-2, 0, 2],
				[-2, 1, 1],
			]),
			t({ nums: [0, 0, 0] }, [[0, 0, 0]]),
			t({ nums: [1, 2, 3] }, []),
			t({ nums: [] }, []),
			t({ nums: [-1, -1, 2, 2, 0] }, [[-1, -1, 2]]),
			t({ nums: Array(200).fill(0) }, [[0, 0, 0]]),
		],
		"nested-sets",
	),
	problem(3, "input={s:string}；返回不含重复字符的最长连续子串长度。输入使用 ASCII 字符。", [
		t({ s: "abcaef" }, 5),
		t({ s: "aaaa" }, 1),
		t({ s: "" }, 0),
		t({ s: "dvdf" }, 3),
		t({ s: "abba" }, 2),
		t({ s: "abcdef" }, 6),
	]),
	problem(438, "input={s:string,p:string}；按升序返回 s 中与非空 p 互为字母异位词的子串起始下标。字符为小写 ASCII。", [
		t({ s: "abacb", p: "abc" }, [1, 2]),
		t({ s: "aaaa", p: "aa" }, [0, 1, 2]),
		t({ s: "a", p: "ab" }, []),
		t({ s: "baa", p: "aa" }, [1]),
		t({ s: "abc", p: "d" }, []),
		t({ s: "abab", p: "ab" }, [0, 1, 2]),
	]),
	problem(560, "input={nums:number[],k:number}；统计和为 k 的非空连续子数组数量，允许负数。", [
		t({ nums: [1, 2, 1, 2], k: 3 }, 3),
		t({ nums: [0, 0], k: 0 }, 3),
		t({ nums: [1, -1, 0], k: 0 }, 3),
		t({ nums: [-1, -1, 1], k: -1 }, 3),
		t({ nums: [5], k: 0 }, 0),
		t({ nums: [3], k: 3 }, 1),
	]),
	problem(53, "input={nums:number[]}；返回非空连续子数组的最大和，nums 非空。", [
		t({ nums: [-3, 2, -1, 4, -5] }, 5),
		t({ nums: [-4, -2, -7] }, -2),
		t({ nums: [0] }, 0),
		t({ nums: [5] }, 5),
		t({ nums: [2, 3, -1, 2] }, 6),
		t({ nums: Array(20000).fill(1) }, 20000),
	]),
	problem(56, "input={intervals:number[][]}；合并重叠闭区间，按起点升序返回区间。", [
		t(
			{
				intervals: [
					[5, 8],
					[1, 3],
					[2, 4],
				],
			},
			[
				[1, 4],
				[5, 8],
			],
		),
		t(
			{
				intervals: [
					[1, 2],
					[2, 3],
				],
			},
			[[1, 3]],
		),
		t(
			{
				intervals: [
					[1, 10],
					[2, 3],
					[4, 5],
				],
			},
			[[1, 10]],
		),
		t({ intervals: [[2, 2]] }, [[2, 2]]),
		t(
			{
				intervals: [
					[3, 4],
					[1, 2],
				],
			},
			[
				[1, 2],
				[3, 4],
			],
		),
	]),
	problem(189, "input={nums:number[],k:number}；返回将非空 nums 向右轮转非负 k 次后的数组。", [
		t({ nums: [1, 2, 3, 4], k: 1 }, [4, 1, 2, 3]),
		t({ nums: [1, 2, 3], k: 4 }, [3, 1, 2]),
		t({ nums: [1], k: 100 }, [1]),
		t({ nums: [1, 2], k: 0 }, [1, 2]),
		t({ nums: [-1, 0, 1], k: 3 }, [-1, 0, 1]),
	]),
	problem(238, "input={nums:number[]}；返回每个位置之外所有元素的乘积。至少两个元素，禁止使用除法。", [
		t({ nums: [2, 3, 4] }, [12, 8, 6]),
		t({ nums: [0, 2, 3] }, [6, 0, 0]),
		t({ nums: [0, 0, 3] }, [0, 0, 0]),
		t({ nums: [-1, 2, -3] }, [-6, 3, -2]),
		t({ nums: [5, 7] }, [7, 5]),
	]),
	problem(73, "input={matrix:number[][]}；将原始零元素所在的整行整列置零后返回矩阵。矩阵为非空矩形。", [
		t(
			{
				matrix: [
					[1, 2],
					[3, 0],
				],
			},
			[
				[1, 0],
				[0, 0],
			],
		),
		t({ matrix: [[1, 2, 3]] }, [[1, 2, 3]]),
		t({ matrix: [[0], [2], [3]] }, [[0], [0], [0]]),
		t(
			{
				matrix: [
					[1, 0, 3],
					[4, 5, 6],
					[7, 8, 0],
				],
			},
			[
				[0, 0, 0],
				[4, 0, 0],
				[0, 0, 0],
			],
		),
		t(
			{
				matrix: [
					[1, 2],
					[3, 4],
				],
			},
			[
				[1, 2],
				[3, 4],
			],
		),
	]),
	problem(54, "input={matrix:number[][]}；从左上角开始按顺时针螺旋顺序返回所有元素。矩阵为非空矩形。", [
		t(
			{
				matrix: [
					[1, 2, 3],
					[4, 5, 6],
				],
			},
			[1, 2, 3, 6, 5, 4],
		),
		t({ matrix: [[1]] }, [1]),
		t({ matrix: [[1], [2], [3]] }, [1, 2, 3]),
		t({ matrix: [[1, 2, 3]] }, [1, 2, 3]),
		t(
			{
				matrix: [
					[1, 2, 3],
					[4, 5, 6],
					[7, 8, 9],
				],
			},
			[1, 2, 3, 6, 9, 8, 7, 4, 5],
		),
	]),
	problem(48, "input={matrix:number[][]}；返回非空方阵顺时针旋转 90 度后的矩阵。", [
		t(
			{
				matrix: [
					[1, 2],
					[3, 4],
				],
			},
			[
				[3, 1],
				[4, 2],
			],
		),
		t({ matrix: [[7]] }, [[7]]),
		t(
			{
				matrix: [
					[1, 2, 3],
					[4, 5, 6],
					[7, 8, 9],
				],
			},
			[
				[7, 4, 1],
				[8, 5, 2],
				[9, 6, 3],
			],
		),
		t(
			{
				matrix: [
					[0, -1],
					[-2, 3],
				],
			},
			[
				[-2, 0],
				[3, -1],
			],
		),
	]),
	problem(240, "input={matrix:number[][],target:number}；判断 target 是否存在。每行和每列均升序排列。", [
		t(
			{
				matrix: [
					[1, 4, 7],
					[2, 5, 8],
					[3, 6, 9],
				],
				target: 6,
			},
			true,
		),
		t(
			{
				matrix: [
					[1, 4],
					[2, 5],
				],
				target: 3,
			},
			false,
		),
		t({ matrix: [[1]], target: 1 }, true),
		t(
			{
				matrix: [
					[-3, -1],
					[0, 2],
				],
				target: -1,
			},
			true,
		),
		t(
			{
				matrix: [
					[1, 1],
					[1, 2],
				],
				target: 0,
			},
			false,
		),
	]),
	problem(
		2,
		"input={l1:number[],l2:number[]}；数组按低位在前表示非负十进制整数。返回同样表示的和，除 [0] 外不得包含多余的最高位零。",
		[
			t({ l1: [1, 2], l2: [9] }, [0, 3]),
			t({ l1: [0], l2: [0] }, [0]),
			t({ l1: [9, 9, 9], l2: [1] }, [0, 0, 0, 1]),
			t({ l1: [2], l2: [3, 4] }, [5, 4]),
			t({ l1: Array(80).fill(9), l2: [1] }, [...Array(80).fill(0), 1]),
		],
	),
	problem(19, "input={head:number[],n:number}；数组表示链表，删除倒数第 n 个元素并返回剩余值。1<=n<=length。", [
		t({ head: [1, 2, 3, 4], n: 2 }, [1, 2, 4]),
		t({ head: [1], n: 1 }, []),
		t({ head: [1, 2], n: 2 }, [2]),
		t({ head: [1, 2], n: 1 }, [1]),
		t({ head: [5, 5, 5], n: 2 }, [5, 5]),
	]),
	problem(24, "input={head:number[]}；数组表示链表，两两交换相邻元素并返回值，奇数长度时保留最后一个元素。", [
		t({ head: [1, 2, 3, 4] }, [2, 1, 4, 3]),
		t({ head: [] }, []),
		t({ head: [1] }, [1]),
		t({ head: [1, 2, 3] }, [2, 1, 3]),
		t({ head: [-1, 0, 2, 9, 3] }, [0, -1, 9, 2, 3]),
	]),
	problem(
		98,
		"input={root:(number|null)[]}；使用紧凑层序编码，仅为非空父节点消费子节点槽位。判断是否为严格二叉搜索树，不允许重复值。",
		[
			t({ root: [2, 1, 3] }, true),
			t({ root: [5, 1, 7, null, null, 4, 8] }, false),
			t({ root: [2, 2, 3] }, false),
			t({ root: [0, null, -1] }, false),
			t({ root: [-2147483648, null, 2147483647] }, true),
		],
	),
	problem(
		102,
		"input={root:(number|null)[]}；使用紧凑层序编码，仅为非空父节点消费子节点槽位。按深度返回各层从左到右的数值数组。",
		[
			t({ root: [1, 2, 3, null, 4] }, [[1], [2, 3], [4]]),
			t({ root: [] }, []),
			t({ root: [1] }, [[1]]),
			t({ root: [1, null, 2, 3] }, [[1], [2], [3]]),
			t({ root: [1, 2, 3, 4, 5, 6, 7] }, [[1], [2, 3], [4, 5, 6, 7]]),
		],
	),
	problem(
		105,
		"input={preorder:number[],inorder:number[]}；互不重复的数值描述同一二叉树。返回包含 null 子节点占位的紧凑层序编码，省略末尾 null。",
		[
			t({ preorder: [2, 1, 3], inorder: [1, 2, 3] }, [2, 1, 3]),
			t({ preorder: [1], inorder: [1] }, [1]),
			t({ preorder: [1, 2, 3], inorder: [1, 2, 3] }, [1, null, 2, null, 3]),
			t({ preorder: [3, 2, 1], inorder: [1, 2, 3] }, [3, 2, null, 1]),
			t({ preorder: [3, 9, 20, 15, 7], inorder: [9, 3, 15, 20, 7] }, [3, 9, 20, null, null, 15, 7]),
		],
	),
	problem(200, "input={grid:string[][]}；矩形网格包含 '0' 或 '1'。统计上下左右四方向连通的陆地分量。", [
		t(
			{
				grid: [
					["1", "0"],
					["0", "1"],
				],
			},
			2,
		),
		t({ grid: [["0"]] }, 0),
		t({ grid: [["1"]] }, 1),
		t(
			{
				grid: [
					["1", "1", "0"],
					["0", "1", "0"],
					["1", "0", "1"],
				],
			},
			3,
		),
		t({ grid: [["1", "0", "1", "1"]] }, 2),
	]),
	problem(
		207,
		"input={numCourses:number,prerequisites:number[][]}；[a,b] 表示先修 b 才能修 a。判断能否完成所有课程。",
		[
			t({ numCourses: 2, prerequisites: [[1, 0]] }, true),
			t(
				{
					numCourses: 2,
					prerequisites: [
						[1, 0],
						[0, 1],
					],
				},
				false,
			),
			t({ numCourses: 1, prerequisites: [] }, true),
			t(
				{
					numCourses: 3,
					prerequisites: [
						[1, 0],
						[2, 1],
						[0, 2],
					],
				},
				false,
			),
			t(
				{
					numCourses: 4,
					prerequisites: [
						[1, 0],
						[2, 0],
						[3, 1],
						[3, 2],
					],
				},
				true,
			),
		],
	),
	problem(
		46,
		"input={nums:number[]}；数值互不重复，返回所有排列，仅结果数组的外层顺序不限。",
		[
			t({ nums: [1, 2] }, [
				[1, 2],
				[2, 1],
			]),
			t({ nums: [0] }, [[0]]),
			t({ nums: [1, 2, 3] }, [
				[1, 2, 3],
				[1, 3, 2],
				[2, 1, 3],
				[2, 3, 1],
				[3, 1, 2],
				[3, 2, 1],
			]),
			t({ nums: [-1, 2] }, [
				[-1, 2],
				[2, -1],
			]),
		],
		"outer-set",
	),
	problem(
		78,
		"input={nums:number[]}；数值互不重复，返回包含空集的所有子集，元素和子集顺序均不限。",
		[
			t({ nums: [1, 2] }, [[], [1], [2], [1, 2]]),
			t({ nums: [] }, [[]]),
			t({ nums: [0] }, [[], [0]]),
			t({ nums: [1, 2, 3] }, [[], [1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]]),
			t({ nums: [-1, 2] }, [[], [-1], [2], [-1, 2]]),
		],
		"nested-sets",
	),
	problem(
		39,
		"input={candidates:number[],target:number}；互不重复的正候选数可重复使用。返回和为 target 的所有不重复组合，顺序不限。",
		[
			t({ candidates: [2, 3, 5], target: 8 }, [
				[2, 2, 2, 2],
				[2, 3, 3],
				[3, 5],
			]),
			t({ candidates: [2], target: 1 }, []),
			t({ candidates: [2, 3], target: 6 }, [
				[2, 2, 2],
				[3, 3],
			]),
			t({ candidates: [7, 2], target: 7 }, [[7]]),
			t({ candidates: [1], target: 3 }, [[1, 1, 1]]),
		],
		"nested-sets",
	),
	problem(79, "input={board:string[][],word:string}；判断能否通过上下左右移动拼出 word，同一单元格不能重复使用。", [
		t(
			{
				board: [
					["A", "B"],
					["C", "D"],
				],
				word: "ABD",
			},
			true,
		),
		t(
			{
				board: [
					["A", "B"],
					["C", "D"],
				],
				word: "ABA",
			},
			false,
		),
		t({ board: [["A"]], word: "A" }, true),
		t({ board: [["A", "A"]], word: "AAA" }, false),
		t(
			{
				board: [
					["A", "B"],
					["C", "D"],
				],
				word: "AD",
			},
			false,
		),
	]),
	problem(
		33,
		"input={nums:number[],target:number}；nums 为严格递增数组的旋转结果。以对数时间搜索，返回 target 下标，不存在则返回 -1。",
		[
			t({ nums: [4, 5, 6, 1, 2, 3], target: 2 }, 4),
			t({ nums: [4, 5, 6, 1, 2, 3], target: 7 }, -1),
			t({ nums: [1], target: 0 }, -1),
			t({ nums: [3, 1], target: 1 }, 1),
			t({ nums: [1, 2, 3], target: 1 }, 0),
			t({ nums: [], target: 2 }, -1),
		],
	),
	problem(215, "input={nums:number[],k:number}；返回第 k 大元素，重复值分别计数。1<=k<=length。", [
		t({ nums: [3, 1, 5, 2, 4], k: 2 }, 4),
		t({ nums: [2, 2, 1], k: 2 }, 2),
		t({ nums: [-3, -1, -2], k: 3 }, -3),
		t({ nums: [8], k: 1 }, 8),
		t({ nums: [9, 8, 7, 6], k: 1 }, 9),
	]),
	problem(
		322,
		"input={coins:number[],amount:number}；正整数硬币数量不限，返回凑出非负 amount 所需的最少硬币数，无法凑出则返回 -1。",
		[
			t({ coins: [1, 3, 4], amount: 6 }, 2),
			t({ coins: [2], amount: 3 }, -1),
			t({ coins: [2], amount: 0 }, 0),
			t({ coins: [2, 5, 10], amount: 12 }, 2),
			t({ coins: [7, 3], amount: 14 }, 2),
			t({ coins: [1], amount: 10000 }, 10000),
		],
	),
	problem(42, "input={height:number[]}；返回非负、单位宽度柱子所能接住的雨水量。", [
		t({ height: [3, 0, 2, 0, 4] }, 7),
		t({ height: [1, 2, 3] }, 0),
		t({ height: [3, 2, 1] }, 0),
		t({ height: [2, 0, 2] }, 2),
		t({ height: [0] }, 0),
		t({ height: [5, 0, 0, 0, 5] }, 15),
	]),
	problem(239, "input={nums:number[],k:number}；返回每个大小为 k 的连续窗口的最大值。1<=k<=length。", [
		t({ nums: [2, 1, 4, 3], k: 2 }, [2, 4, 4]),
		t({ nums: [1], k: 1 }, [1]),
		t({ nums: [-3, -1, -2], k: 2 }, [-1, -1]),
		t({ nums: [4, 4, 2, 4], k: 3 }, [4, 4]),
		t({ nums: [3, 2, 1], k: 3 }, [3]),
		t(
			{ nums: Array.from({ length: 20000 }, (_, i) => i), k: 10000 },
			Array.from({ length: 10001 }, (_, i) => i + 9999),
		),
	]),
	problem(
		76,
		"input={s:string,t:string}；返回 s 中包含非空 t 全部字符及其重复次数的最短连续子串，不存在则返回 ''。用例的最小覆盖子串唯一。",
		[
			t({ s: "xyabzc", t: "abc" }, "abzc"),
			t({ s: "a", t: "aa" }, ""),
			t({ s: "baa", t: "aa" }, "aa"),
			t({ s: "abc", t: "c" }, "c"),
			t({ s: "aaflslflsldkalskaaa", t: "aaa" }, "aaa"),
			t({ s: "a", t: "b" }, ""),
		],
	),
	problem(23, "input={lists:number[][]}；每个数组表示一条升序链表，返回合并后升序排列的所有数值。", [
		t({ lists: [[1, 4], [2, 3], []] }, [1, 2, 3, 4]),
		t({ lists: [] }, []),
		t({ lists: [[]] }, []),
		t({ lists: [[-3, -1], [-2, 0], [0]] }, [-3, -2, -1, 0, 0]),
		t({ lists: [[1], [1], [1]] }, [1, 1, 1]),
	]),
	problem(25, "input={head:number[],k:number}；每 k 个链表元素为一组反转，不足 k 个的最后一组保持不变。", [
		t({ head: [1, 2, 3, 4, 5], k: 2 }, [2, 1, 4, 3, 5]),
		t({ head: [1, 2, 3, 4, 5], k: 3 }, [3, 2, 1, 4, 5]),
		t({ head: [1], k: 1 }, [1]),
		t({ head: [1, 2, 3], k: 3 }, [3, 2, 1]),
		t({ head: [1, 2, 3, 4], k: 1 }, [1, 2, 3, 4]),
	]),
	problem(
		124,
		"input={root:(number|null)[]}；非空二叉树使用紧凑层序编码。返回任意两节点之间非空简单路径的最大和，路径不必经过根节点。",
		[
			t({ root: [1, 2, 3] }, 6),
			t({ root: [-3] }, -3),
			t({ root: [-10, 9, 20, null, null, 15, 7] }, 42),
			t({ root: [2, -1] }, 2),
			t({ root: [-2, -1, -3] }, -1),
			t({ root: [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1] }, 48),
		],
	),
	problem(84, "input={heights:number[]}；非负柱高组成单位宽度柱状图，返回其下方最大矩形面积。", [
		t({ heights: [2, 1, 5, 6, 2, 3] }, 10),
		t({ heights: [2, 4] }, 4),
		t({ heights: [0] }, 0),
		t({ heights: [2, 2, 2] }, 6),
		t({ heights: [4, 3, 2, 1] }, 6),
		t({ heights: Array(20000).fill(2) }, 40000),
	]),
	problem(4, "input={nums1:number[],nums2:number[]}；两个升序数组的总长度大于零。使用对数时间搜索，返回数值中位数。", [
		t({ nums1: [1, 3], nums2: [2] }, 2),
		t({ nums1: [1, 2], nums2: [3, 4] }, 2.5),
		t({ nums1: [], nums2: [1] }, 1),
		t({ nums1: [0, 0], nums2: [0, 0] }, 0),
		t({ nums1: [-5, -2], nums2: [-3, -1] }, -2.5),
		t({ nums1: [1], nums2: [2, 3, 4, 5, 6] }, 3.5),
	]),
	problem(
		295,
		"input={operations:(['add',number]|['median'])[]}；维护数据流，仅按顺序返回中位数查询结果。每次查询前至少已插入一个数值。",
		[
			t({ operations: [["add", 1], ["add", 2], ["median"], ["add", 3], ["median"]] }, [1.5, 2]),
			t({ operations: [["add", -2], ["median"]] }, [-2]),
			t({ operations: [["add", 5], ["add", 5], ["median"]] }, [5]),
			t(
				{ operations: [["add", -1], ["add", 0], ["median"], ["add", 10], ["median"], ["add", -5], ["median"]] },
				[-0.5, 0, -0.5],
			),
		],
	),
	problem(32, "input={s:string}；字符串仅含括号，返回最长连续有效括号子串的长度。", [
		t({ s: "(()" }, 2),
		t({ s: ")()())" }, 4),
		t({ s: "" }, 0),
		t({ s: "()(())" }, 6),
		t({ s: "))))" }, 0),
		t({ s: "(()())()" }, 8),
	]),
];
