interface CourseScheduleInput {
	numCourses: number;
	prerequisites: number[][];
}

function parseInput(input: unknown): CourseScheduleInput {
	if (typeof input !== 'object' || input === null) {
		throw new TypeError('input must be an object with numCourses and prerequisites');
	}
	const { numCourses, prerequisites } = input as {
		numCourses?: unknown;
		prerequisites?: unknown;
	};
	if (typeof numCourses !== 'number' || !Number.isFinite(numCourses) || !Number.isInteger(numCourses)) {
		throw new TypeError('numCourses must be an integer');
	}
	let edges: number[][] = [];
	if (prerequisites !== undefined && prerequisites !== null) {
		if (!Array.isArray(prerequisites)) {
			throw new TypeError('prerequisites must be an array of [a, b] pairs');
		}
		edges = prerequisites.map((pair, index) => {
			if (!Array.isArray(pair) || pair.length !== 2) {
				throw new TypeError(`prerequisites[${index}] must be a pair [a, b]`);
			}
			const [a, b] = pair as unknown[];
			if (
				typeof a !== 'number' ||
				typeof b !== 'number' ||
				!Number.isInteger(a) ||
				!Number.isInteger(b)
			) {
				throw new TypeError(`prerequisites[${index}] must contain integers`);
			}
			return [a, b];
		});
	}
	return { numCourses, prerequisites: edges };
}

export function solve(input: unknown): unknown {
	const { numCourses, prerequisites } = parseInput(input);
	if (numCourses <= 0) return true;

	// graph[b] = 所有以 b 为先修课的课程 a；indegree[a] = a 的先修课数量
	const graph: number[][] = Array.from({ length: numCourses }, () => []);
	const indegree: number[] = new Array(numCourses).fill(0);

	for (const [a, b] of prerequisites) {
		if (a < 0 || a >= numCourses || b < 0 || b >= numCourses) {
			throw new RangeError(`course index out of range: [${a}, ${b}]`);
		}
		graph[b].push(a);
		indegree[a] += 1;
	}

	// Kahn 拓扑排序：入度为 0 的课程先修
	const queue: number[] = [];
	for (let i = 0; i < numCourses; i++) {
		if (indegree[i] === 0) queue.push(i);
	}

	let head = 0;
	let finished = 0;
	while (head < queue.length) {
		const course = queue[head++];
		finished += 1;
		for (const next of graph[course]) {
			indegree[next] -= 1;
			if (indegree[next] === 0) queue.push(next);
		}
	}

	return finished === numCourses;
}

export default solve;
