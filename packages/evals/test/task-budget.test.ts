import { describe, expect, it } from "vitest";
import { EvaluationBudget } from "../src/task-agent/budget.ts";

describe("evaluation budget feedback", () => {
	it("warns at eighty percent, stops at the exact cap and does not count blocked attempts", () => {
		const budget = new EvaluationBudget(10);
		for (let count = 0; count < 7; count++) expect(budget.take()).toBe(true);
		expect(budget.message).not.toContain("优先处理");
		budget.take();
		expect(budget.message).toContain("剩余 2 次");
		expect(budget.message).toContain("优先处理");
		budget.take();
		budget.take();
		expect(budget.exhausted).toBe(true);
		expect(budget.take()).toBe(false);
		expect(budget.message).toContain("10/10");
	});
});
