interface CourseScheduleInput {
  numCourses: number;
  prerequisites: number[][];
}

function parseInput(input: unknown): CourseScheduleInput | null {
  if (input === null || typeof input !== 'object') return null;
  const record = input as Record<string, unknown>;
  const numCourses = record.numCourses;
  if (typeof numCourses !== 'number' || !Number.isInteger(numCourses) || numCourses < 0) {
    return null;
  }
  const rawPrerequisites = record.prerequisites;
  if (rawPrerequisites === undefined || rawPrerequisites === null) {
    return { numCourses, prerequisites: [] };
  }
  if (!Array.isArray(rawPrerequisites)) return null;
  const prerequisites: number[][] = [];
  for (const pair of rawPrerequisites) {
    if (!Array.isArray(pair) || pair.length < 2) return null;
    const a = pair[0];
    const b = pair[1];
    if (typeof a !== 'number' || typeof b !== 'number') return null;
    if (!Number.isInteger(a) || !Number.isInteger(b)) return null;
    if (a < 0 || a >= numCourses || b < 0 || b >= numCourses) return null;
    prerequisites.push([a, b]);
  }
  return { numCourses, prerequisites };
}

/**
 * Determines whether all courses can be finished.
 * prerequisites[i] = [a, b] means course b must be taken before course a.
 * Uses Kahn's topological sort (adjacency list + indegree) to detect cycles.
 */
export function solve(input: unknown): unknown {
  const parsed = parseInput(input);
  if (parsed === null) return false;
  const { numCourses, prerequisites } = parsed;

  if (numCourses === 0) return true;

  const adjacency: number[][] = Array.from({ length: numCourses }, () => []);
  const indegree = new Array<number>(numCourses).fill(0);

  for (const [a, b] of prerequisites) {
    if (a === b) return false; // self-loop is an immediate cycle
    adjacency[b].push(a);
    indegree[a] += 1;
  }

  const queue: number[] = [];
  for (let course = 0; course < numCourses; course += 1) {
    if (indegree[course] === 0) queue.push(course);
  }

  let processed = 0;
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    processed += 1;
    for (const next of adjacency[current]) {
      indegree[next] -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }

  return processed === numCourses;
}
