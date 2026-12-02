/** Frozen official problem text; preserve HTML, examples, constraints and image references without summarizing. */
import { createHash } from "node:crypto";
import statements from "../../fixtures/task-agent/full-statements.json" with { type: "json" };
import type { CodingCase } from "./cases.ts";
import { leetcodeStarter } from "./cpp.ts";

export function fullStatementTask(problem: CodingCase): string {
	const statement = statements.problems.find((entry) => entry.id === problem.id);
	if (!statement || createHash("sha256").update(statement.html).digest("hex") !== statement.sha256)
		throw new Error(`Missing or changed official statement ${problem.id}`);
	return `# ${problem.title}\n来源： ${statement.url}\n获取时间： ${statements.fetchedAt}\n题面 SHA256： ${statement.sha256}\n\n## 官方完整题面（HTML）\n${statement.html}\n\n## 官方 C++ 模板（必须遵守）\n\`\`\`cpp\n${leetcodeStarter(problem.id)}\n\`\`\`\n\n## 评测接口适配\n必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。\n${problem.contract}\n以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。\n仅修改 solution.cpp，不得修改 public-tests.mjs。\n补充本地公开示例：\n${JSON.stringify(problem.examples.slice(0, 2), null, 2)}\n`;
}
