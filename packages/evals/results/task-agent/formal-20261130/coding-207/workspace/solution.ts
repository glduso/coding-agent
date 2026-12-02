type CourseInput = { numCourses?: unknown; prerequisites?: unknown };

export function solve(input: unknown): unknown {
  const data = (input ?? {}) as CourseInput;
  const numCourses = Number(data.numCourses ?? 0);
  const prerequisites = Array.isArray(data.prerequisites) ? data.prerequisites : [];

  if (!Number.isFinite(numCourses) || numCourses <= 0) return true;

  const indegree = new Array<number>(numCourses).fill(0);
  const adjacency: number[][] = Array.from({ length: numCourses }, () => []);

  // [a, b] means b must precede a, so edge b -> a.
  for (const pair of prerequisites) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const a = Number(pair[0]);
    const b = Number(pair[1]);
    if (!Number.isInteger(a) || !Number.isInteger(b)) continue;
    if (a < 0 || a >= numCourses || b < 0 || b >= numCourses) continue;
    adjacency[b].push(a);
    indegree[a] += 1;
  }

  // Kahn's topological sort: detect whether a full ordering exists.
  const queue: number[] = [];
  for (let i = 0; i < numCourses; i++) {
    if (indegree[i] === 0) queue.push(i);
  }

  let processed = 0;
  for (let head = 0; head < queue.length; head++) {
    const course = queue[head];
    processed += 1;
    for (const next of adjacency[course]) {
      indegree[next] -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }

  return processed === numCourses;
}
