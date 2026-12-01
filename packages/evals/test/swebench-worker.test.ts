import { describe, expect, it } from "vitest";
import { approveSwebenchCheck } from "../src/swebench/worker.ts";

describe("SWE-bench verification approval adapter", () => {
	it("approves only the host-owned container test wrapper through run_check", () => {
		const wrapper = "D:/runs/case/check.mjs";
		expect(
			approveSwebenchCheck(wrapper, "Allow run_check once?", {
				executable: process.execPath,
				args: [wrapper, "python", "-m", "pytest"],
			}),
		).toBe(true);
		for (const input of [
			null,
			{ executable: "python", args: ["test.py"] },
			{ executable: process.execPath, args: ["evil.mjs"] },
			{ executable: process.execPath, args: [wrapper, 7] },
		])
			expect(() => approveSwebenchCheck(wrapper, "Allow run_check once?", input)).toThrow("验证命令参数不合规");
		expect(() =>
			approveSwebenchCheck(wrapper, "Allow run_check once?", {
				executable: process.execPath,
				args: ["-c", "import pandas"],
			}),
		).toThrow("不要把 Python 代码传给 node -c");
		expect(
			approveSwebenchCheck(wrapper, "Allow bash once?", { executable: process.execPath, args: [wrapper, "python"] }),
		).toBe(false);
	});
});
