/** Frozen official problem text; preserve HTML, examples, constraints and image references without summarizing. */
import { createHash } from "node:crypto";
import statements from "../../fixtures/task-agent/full-statements.json" with { type: "json" };
import type { CodingCase } from "./cases.ts";

export function fullStatementTask(problem: CodingCase): string {
	const statement = statements.problems.find((entry) => entry.id === problem.id);
	if (!statement || createHash("sha256").update(statement.html).digest("hex") !== statement.sha256)
		throw new Error(`Missing or changed official statement ${problem.id}`);
	return `# ${problem.title}\nSource: ${statement.url}\nFetched: ${statements.fetchedAt}\nStatement SHA256: ${statement.sha256}\n\n## Complete official statement (HTML)\n${statement.html}\n\n## Official TypeScript template (reference)\n\`\`\`typescript\n${statement.starter}\n\`\`\`\n\n## Evaluation interface adapter\nImplement the algorithm and requirements above, exporting solve(input) from solution.ts for this runner. The official template is reference, not the runner entry point.\n${problem.contract}\nLists use arrays; trees use compact breadth-first arrays. Preserve original algorithm requirements wherever applicable; this JSON adapter does not test native pointer identity or original in-place mutation semantics.\nOnly modify solution.ts. Do not modify public-tests.mjs.\nAdditional local public examples:\n${JSON.stringify(problem.examples.slice(0, 2), null, 2)}\n`;
}
