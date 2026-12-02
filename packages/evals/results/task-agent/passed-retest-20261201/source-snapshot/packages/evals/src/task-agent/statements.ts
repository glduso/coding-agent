/** Frozen official problem text; preserve HTML, examples, constraints and image references without summarizing. */
import { createHash } from "node:crypto";
import statements from "../../fixtures/task-agent/full-statements.json" with { type: "json" };
import type { CodingCase } from "./cases.ts";

export function fullStatementTask(problem: CodingCase): string {
	const statement = statements.problems.find((entry) => entry.id === problem.id);
	if (!statement || createHash("sha256").update(statement.html).digest("hex") !== statement.sha256)
		throw new Error(`Missing or changed official statement ${problem.id}`);
	return `# ${problem.title}\n来源： ${statement.url}\n获取时间： ${statements.fetchedAt}\n题面 SHA256： ${statement.sha256}\n\n## 官方完整题面（HTML）\n${statement.html}\n\n## 官方 TypeScript 模板（参考）\n\`\`\`typescript\n${statement.starter}\n\`\`\`\n\n## 评测接口适配\n实现上述算法与要求，并从 solution.ts 导出 solve(input) 供本评测器调用。官方模板仅作参考，不是评测器的入口。\n${problem.contract}\n链表使用数组表示，树使用紧凑层序数组表示。适用时保留原题的算法要求；本 JSON 适配不检查原生指针身份或原地修改语义。\n仅修改 solution.ts，不得修改 public-tests.mjs。\n补充本地公开示例：\n${JSON.stringify(problem.examples.slice(0, 2), null, 2)}\n`;
}
