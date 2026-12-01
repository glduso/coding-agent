import { describe, expect, it } from "vitest";
import cohort from "../fixtures/swebench-verified/cohorts/extension6-20261201.json" with { type: "json" };
import { loadSwebenchTasks } from "../src/swebench/dataset.ts";

describe("six new SWE-bench cases without Django", () => {
	it("freezes six unique new repositories and retains four previous results separately", () => {
		const tasks = loadSwebenchTasks();
		const selected = cohort.ids.map((id) => tasks.find((task) => task.instance_id === id)!);
		expect(selected).toHaveLength(6);
		expect(selected.every(Boolean)).toBe(true);
		expect(new Set(cohort.ids).size).toBe(6);
		expect(new Set(selected.map((task) => task.repo)).size).toBe(6);
		expect(selected.every((task) => task.repo !== "django/django")).toBe(true);
		expect(cohort.retainedPreviousIds).toHaveLength(4);
		expect(cohort.ids.every((id) => !cohort.retainedPreviousIds.includes(id))).toBe(true);
	});
});
