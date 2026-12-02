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
	return { id, title: info.title, difficulty: info.difficulty, url: info.url, contract, examples, normalization };
}

/** First two examples are public; remaining cases stay outside the model workspace. */
export const codingCases: CodingCase[] = [
	problem(
		49,
		"input={strs:string[]}; return groups of anagrams. Group order and word order do not matter.",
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
	problem(
		128,
		"input={nums:number[]}; return the longest consecutive-value sequence length; duplicates do not extend a sequence.",
		[
			t({ nums: [8, 1, 3, 2, 10] }, 3),
			t({ nums: [] }, 0),
			t({ nums: [1, 1, 2] }, 2),
			t({ nums: [-2, -1, 0, 2] }, 3),
			t({ nums: [7] }, 1),
			t({ nums: [2, 0, 1, 4, 3, 3] }, 5),
		],
	),
	problem(11, "input={height:number[]}; return max area between two vertical lines with unit index spacing.", [
		t({ height: [2, 5, 3, 4] }, 8),
		t({ height: [1, 1] }, 1),
		t({ height: [0, 0, 0] }, 0),
		t({ height: [4, 3, 2, 1, 4] }, 16),
		t({ height: [1, 2, 1] }, 2),
		t({ height: Array(20000).fill(1) }, 19999),
	]),
	problem(
		15,
		"input={nums:number[]}; return unique value triplets summing to zero. Triplet and output order do not matter.",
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
	problem(
		3,
		"input={s:string}; return the length of the longest contiguous substring with no repeated character. Inputs are ASCII.",
		[
			t({ s: "abcaef" }, 5),
			t({ s: "aaaa" }, 1),
			t({ s: "" }, 0),
			t({ s: "dvdf" }, 3),
			t({ s: "abba" }, 2),
			t({ s: "abcdef" }, 6),
		],
	),
	problem(
		438,
		"input={s:string,p:string}; return ascending start indices of substrings of s that are anagrams of nonempty p. Lowercase ASCII.",
		[
			t({ s: "abacb", p: "abc" }, [1, 2]),
			t({ s: "aaaa", p: "aa" }, [0, 1, 2]),
			t({ s: "a", p: "ab" }, []),
			t({ s: "baa", p: "aa" }, [1]),
			t({ s: "abc", p: "d" }, []),
			t({ s: "abab", p: "ab" }, [0, 1, 2]),
		],
	),
	problem(
		560,
		"input={nums:number[],k:number}; count nonempty contiguous subarrays whose sum is k. Negative values are allowed.",
		[
			t({ nums: [1, 2, 1, 2], k: 3 }, 3),
			t({ nums: [0, 0], k: 0 }, 3),
			t({ nums: [1, -1, 0], k: 0 }, 3),
			t({ nums: [-1, -1, 1], k: -1 }, 3),
			t({ nums: [5], k: 0 }, 0),
			t({ nums: [3], k: 3 }, 1),
		],
	),
	problem(53, "input={nums:number[]}; return maximum sum of a nonempty contiguous subarray; nums is nonempty.", [
		t({ nums: [-3, 2, -1, 4, -5] }, 5),
		t({ nums: [-4, -2, -7] }, -2),
		t({ nums: [0] }, 0),
		t({ nums: [5] }, 5),
		t({ nums: [2, 3, -1, 2] }, 6),
		t({ nums: Array(20000).fill(1) }, 20000),
	]),
	problem(
		56,
		"input={intervals:number[][]}; merge overlapping closed intervals and return intervals ordered by start.",
		[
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
		],
	),
	problem(189, "input={nums:number[],k:number}; return nums rotated right by nonnegative k; the array is nonempty.", [
		t({ nums: [1, 2, 3, 4], k: 1 }, [4, 1, 2, 3]),
		t({ nums: [1, 2, 3], k: 4 }, [3, 1, 2]),
		t({ nums: [1], k: 100 }, [1]),
		t({ nums: [1, 2], k: 0 }, [1, 2]),
		t({ nums: [-1, 0, 1], k: 3 }, [-1, 0, 1]),
	]),
	problem(
		238,
		"input={nums:number[]}; return each position's product of all other values; at least two values. Do not use division.",
		[
			t({ nums: [2, 3, 4] }, [12, 8, 6]),
			t({ nums: [0, 2, 3] }, [6, 0, 0]),
			t({ nums: [0, 0, 3] }, [0, 0, 0]),
			t({ nums: [-1, 2, -3] }, [-6, 3, -2]),
			t({ nums: [5, 7] }, [7, 5]),
		],
	),
	problem(
		73,
		"input={matrix:number[][]}; return matrix after zeroing every row and column containing an original zero. Matrix is nonempty rectangular.",
		[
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
		],
	),
	problem(
		54,
		"input={matrix:number[][]}; return all entries in clockwise spiral order, starting at the top left. Matrix is nonempty rectangular.",
		[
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
		],
	),
	problem(48, "input={matrix:number[][]}; return the nonempty square matrix rotated 90 degrees clockwise.", [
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
	problem(
		240,
		"input={matrix:number[][],target:number}; return whether target exists. Each row and column is sorted ascending.",
		[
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
		],
	),
	problem(
		2,
		"input={l1:number[],l2:number[]}; arrays encode nonnegative integers as least-significant-first decimal digits. Return their sum in the same representation without leading high zeroes except [0].",
		[
			t({ l1: [1, 2], l2: [9] }, [0, 3]),
			t({ l1: [0], l2: [0] }, [0]),
			t({ l1: [9, 9, 9], l2: [1] }, [0, 0, 0, 1]),
			t({ l1: [2], l2: [3, 4] }, [5, 4]),
			t({ l1: Array(80).fill(9), l2: [1] }, [...Array(80).fill(0), 1]),
		],
	),
	problem(
		19,
		"input={head:number[],n:number}; array encodes a linked list. Remove its nth element from the end and return remaining values. 1<=n<=length.",
		[
			t({ head: [1, 2, 3, 4], n: 2 }, [1, 2, 4]),
			t({ head: [1], n: 1 }, []),
			t({ head: [1, 2], n: 2 }, [2]),
			t({ head: [1, 2], n: 1 }, [1]),
			t({ head: [5, 5, 5], n: 2 }, [5, 5]),
		],
	),
	problem(
		24,
		"input={head:number[]}; array encodes a linked list. Swap adjacent pairs and return values; an odd final element stays.",
		[
			t({ head: [1, 2, 3, 4] }, [2, 1, 4, 3]),
			t({ head: [] }, []),
			t({ head: [1] }, [1]),
			t({ head: [1, 2, 3] }, [2, 1, 3]),
			t({ head: [-1, 0, 2, 9, 3] }, [0, -1, 9, 2, 3]),
		],
	),
	problem(
		98,
		"input={root:(number|null)[]}; root is a compact breadth-first binary-tree encoding: consume child slots only for non-null parents. Return whether it is a strict binary search tree; duplicates are invalid.",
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
		"input={root:(number|null)[]}; compact breadth-first binary-tree encoding, consuming child slots only for non-null parents. Return an array of value arrays for each depth, left to right.",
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
		"input={preorder:number[],inorder:number[]}; unique values describe the same binary tree. Return its compact breadth-first encoding with null child placeholders and trailing nulls omitted.",
		[
			t({ preorder: [2, 1, 3], inorder: [1, 2, 3] }, [2, 1, 3]),
			t({ preorder: [1], inorder: [1] }, [1]),
			t({ preorder: [1, 2, 3], inorder: [1, 2, 3] }, [1, null, 2, null, 3]),
			t({ preorder: [3, 2, 1], inorder: [1, 2, 3] }, [3, 2, null, 1]),
			t({ preorder: [3, 9, 20, 15, 7], inorder: [9, 3, 15, 20, 7] }, [3, 9, 20, null, null, 15, 7]),
		],
	),
	problem(
		200,
		"input={grid:string[][]}; rectangular grid contains '0' or '1'. Count four-directionally connected land components.",
		[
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
		],
	),
	problem(
		207,
		"input={numCourses:number,prerequisites:number[][]}; [a,b] means b must precede a. Return whether all courses can be completed.",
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
		"input={nums:number[]}; values are distinct. Return all permutations. Only outer result order is irrelevant.",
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
		"input={nums:number[]}; values are distinct. Return all subsets including empty. Element and subset order are irrelevant.",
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
		"input={candidates:number[],target:number}; distinct positive candidates may be reused. Return unique combinations summing to target; order is irrelevant.",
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
	problem(
		79,
		"input={board:string[][],word:string}; decide whether word can be traced by horizontal/vertical moves, without reusing a cell.",
		[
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
		],
	),
	problem(
		33,
		"input={nums:number[],target:number}; nums is a rotation of a strictly ascending array. Return target's index or -1, using logarithmic search.",
		[
			t({ nums: [4, 5, 6, 1, 2, 3], target: 2 }, 4),
			t({ nums: [4, 5, 6, 1, 2, 3], target: 7 }, -1),
			t({ nums: [1], target: 0 }, -1),
			t({ nums: [3, 1], target: 1 }, 1),
			t({ nums: [1, 2, 3], target: 1 }, 0),
			t({ nums: [], target: 2 }, -1),
		],
	),
	problem(215, "input={nums:number[],k:number}; return the kth largest element, counting duplicates; 1<=k<=length.", [
		t({ nums: [3, 1, 5, 2, 4], k: 2 }, 4),
		t({ nums: [2, 2, 1], k: 2 }, 2),
		t({ nums: [-3, -1, -2], k: 3 }, -3),
		t({ nums: [8], k: 1 }, 8),
		t({ nums: [9, 8, 7, 6], k: 1 }, 9),
	]),
	problem(
		322,
		"input={coins:number[],amount:number}; unlimited positive coins. Return the fewest coins making amount, or -1 if impossible. amount is nonnegative.",
		[
			t({ coins: [1, 3, 4], amount: 6 }, 2),
			t({ coins: [2], amount: 3 }, -1),
			t({ coins: [2], amount: 0 }, 0),
			t({ coins: [2, 5, 10], amount: 12 }, 2),
			t({ coins: [7, 3], amount: 14 }, 2),
			t({ coins: [1], amount: 10000 }, 10000),
		],
	),
	problem(42, "input={height:number[]}; return units of water trapped by nonnegative unit-width bars.", [
		t({ height: [3, 0, 2, 0, 4] }, 7),
		t({ height: [1, 2, 3] }, 0),
		t({ height: [3, 2, 1] }, 0),
		t({ height: [2, 0, 2] }, 2),
		t({ height: [0] }, 0),
		t({ height: [5, 0, 0, 0, 5] }, 15),
	]),
	problem(
		239,
		"input={nums:number[],k:number}; return the maximum for every contiguous window of size k, with 1<=k<=length.",
		[
			t({ nums: [2, 1, 4, 3], k: 2 }, [2, 4, 4]),
			t({ nums: [1], k: 1 }, [1]),
			t({ nums: [-3, -1, -2], k: 2 }, [-1, -1]),
			t({ nums: [4, 4, 2, 4], k: 3 }, [4, 4]),
			t({ nums: [3, 2, 1], k: 3 }, [3]),
			t(
				{ nums: Array.from({ length: 20000 }, (_, i) => i), k: 10000 },
				Array.from({ length: 10001 }, (_, i) => i + 9999),
			),
		],
	),
	problem(
		76,
		"input={s:string,t:string}; return the shortest contiguous substring of s containing every character of nonempty t with multiplicity, or ''. Test cases have a unique minimum.",
		[
			t({ s: "xyabzc", t: "abc" }, "abzc"),
			t({ s: "a", t: "aa" }, ""),
			t({ s: "baa", t: "aa" }, "aa"),
			t({ s: "abc", t: "c" }, "c"),
			t({ s: "aaflslflsldkalskaaa", t: "aaa" }, "aaa"),
			t({ s: "a", t: "b" }, ""),
		],
	),
	problem(
		23,
		"input={lists:number[][]}; each array encodes an ascending linked list. Return all merged values in ascending order.",
		[
			t({ lists: [[1, 4], [2, 3], []] }, [1, 2, 3, 4]),
			t({ lists: [] }, []),
			t({ lists: [[]] }, []),
			t({ lists: [[-3, -1], [-2, 0], [0]] }, [-3, -2, -1, 0, 0]),
			t({ lists: [[1], [1], [1]] }, [1, 1, 1]),
		],
	),
	problem(
		25,
		"input={head:number[],k:number}; reverse each complete group of k linked-list values. Leave a short final group unchanged.",
		[
			t({ head: [1, 2, 3, 4, 5], k: 2 }, [2, 1, 4, 3, 5]),
			t({ head: [1, 2, 3, 4, 5], k: 3 }, [3, 2, 1, 4, 5]),
			t({ head: [1], k: 1 }, [1]),
			t({ head: [1, 2, 3], k: 3 }, [3, 2, 1]),
			t({ head: [1, 2, 3, 4], k: 1 }, [1, 2, 3, 4]),
		],
	),
	problem(
		124,
		"input={root:(number|null)[]}; nonempty compact breadth-first binary tree. Return the maximum sum along a nonempty simple path between any two nodes, not necessarily through root.",
		[
			t({ root: [1, 2, 3] }, 6),
			t({ root: [-3] }, -3),
			t({ root: [-10, 9, 20, null, null, 15, 7] }, 42),
			t({ root: [2, -1] }, 2),
			t({ root: [-2, -1, -3] }, -1),
			t({ root: [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1] }, 48),
		],
	),
	problem(
		84,
		"input={heights:number[]}; nonnegative unit-width histogram bars. Return the largest rectangular area under the histogram.",
		[
			t({ heights: [2, 1, 5, 6, 2, 3] }, 10),
			t({ heights: [2, 4] }, 4),
			t({ heights: [0] }, 0),
			t({ heights: [2, 2, 2] }, 6),
			t({ heights: [4, 3, 2, 1] }, 6),
			t({ heights: Array(20000).fill(2) }, 40000),
		],
	),
	problem(
		4,
		"input={nums1:number[],nums2:number[]}; ascending sorted arrays, combined length>0. Return median as a number, using logarithmic search.",
		[
			t({ nums1: [1, 3], nums2: [2] }, 2),
			t({ nums1: [1, 2], nums2: [3, 4] }, 2.5),
			t({ nums1: [], nums2: [1] }, 1),
			t({ nums1: [0, 0], nums2: [0, 0] }, 0),
			t({ nums1: [-5, -2], nums2: [-3, -1] }, -2.5),
			t({ nums1: [1], nums2: [2, 3, 4, 5, 6] }, 3.5),
		],
	),
	problem(
		295,
		"input={operations:(['add',number]|['median'])[]}; maintain a stream. Return only median query answers in order; each query follows at least one insertion.",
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
	problem(
		32,
		"input={s:string}; string contains only parentheses. Return the length of its longest contiguous valid balanced-parentheses substring.",
		[
			t({ s: "(()" }, 2),
			t({ s: ")()())" }, 4),
			t({ s: "" }, 0),
			t({ s: "()(())" }, 6),
			t({ s: "))))" }, 0),
			t({ s: "(()())()" }, 8),
		],
	),
];
