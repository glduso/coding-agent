import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SessionManager } from "../src/core/session-manager.ts";
import { fileHash, TaskFiles } from "../src/core/task-files.ts";
import { TaskPlanController } from "../src/core/task-plan.ts";
import { runTaskCheck } from "../src/extensions/task-runtime/check.ts";
import { createHarness, type Harness } from "./suite/harness.ts";

describe("durable task plans and file effects", () => {
	const dirs: string[] = [];
	let harness: Harness;
	beforeAll(async () => {
		harness = await createHarness();
	});
	afterAll(() => harness.cleanup());
	afterEach(() => {
		vi.restoreAllMocks();
		for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	function create() {
		const cwd = mkdtempSync(join(tmpdir(), "pi-task-"));
		dirs.push(cwd);
		const manager = SessionManager.create(cwd, cwd);
		const controller = new TaskPlanController(manager);
		controller.create("fix a bug");
		return { cwd, manager, controller, files: new TaskFiles(controller, cwd) };
	}
	function approved(controller: TaskPlanController) {
		controller.submit({ title: "Fix", items: [{ title: "Fix bug", doneWhen: "The regression test passes" }] });
		controller.approve(1);
		controller.startItem(0);
	}

	it("restores approval by version and invalidates it when the plan is revised", () => {
		const { manager, controller } = create();
		approved(controller);
		manager.close();
		const restored = new TaskPlanController(SessionManager.open(manager.getSessionFile()!));
		expect(restored.state?.items[0].status).toBe("running");
		restored.revise();
		expect(() => restored.assertExecutable()).toThrow("approved plan");
		restored.submit({ title: "New plan", items: [{ title: "Test first", doneWhen: "Failing test reproduced" }] });
		expect(() => restored.approve(1)).toThrow("Plan changed");
		restored.approve(2);
		expect(restored.state?.approvedRevision).toBe(2);
	});

	it("uses native writes as evidence and requires a passing real check after changes", async () => {
		const { cwd, controller, files } = create();
		approved(controller);
		await files
			.tools()
			.write.execute(
				"write-1",
				{ path: join(cwd, "a.ts"), content: "fixed" },
				undefined,
				undefined,
				harness.session.extensionRunner.createToolContext("write-1", undefined),
			);
		controller.completeItem(0, ["write-1"]);
		expect(() => controller.finish("done")).toThrow("successful check");
		expect(await runTaskCheck(controller, cwd, "check-1", process.execPath, ["-e", "process.exit(1)"])).toMatchObject(
			{ passed: false },
		);
		expect(() => controller.finish("done")).toThrow();
		expect(await runTaskCheck(controller, cwd, "check-2", process.execPath, ["-e", "process.exit(0)"])).toMatchObject(
			{ passed: true },
		);
		controller.finish("fixed and checked");
		expect(controller.state?.phase).toBe("completed");
	});

	it("reconciles an interrupted write as applied without replay, and detects later conflicts", async () => {
		const { cwd, manager, controller } = create();
		approved(controller);
		const path = join(cwd, "a.ts");
		const content = "already written";
		controller.fileIntent({
			id: "op-1",
			callId: "write-1",
			path,
			before: null,
			expected: createHash("sha256").update(content).digest("hex"),
		});
		writeFileSync(path, content);
		manager.close();
		const resumed = new TaskPlanController(SessionManager.open(manager.getSessionFile()!));
		const files = new TaskFiles(resumed, cwd);
		await files.reconcile();
		expect(resumed.state?.files[0].outcome).toBe("applied");
		expect(readFileSync(path, "utf8")).toBe(content);
		resumed.completeItem(0, ["write-1"]);
		writeFileSync(path, "human changes");
		await files.reconcile();
		expect(() => resumed.assertExecutable()).toThrow("Resolve uncertain file");
		await files.review("op-1");
		expect(resumed.assertExecutable().phase).toBe("verifying");
		expect(resumed.state?.files[0].observed).toBe(await fileHash(path));
	});

	it("distinguishes a write that never happened and blocks unrelated unknown tool effects", async () => {
		const { cwd, manager, controller, files } = create();
		approved(controller);
		controller.fileIntent({
			id: "op",
			callId: "write",
			path: join(cwd, "missing"),
			before: null,
			expected: "a".repeat(64),
		});
		await files.reconcile();
		expect(controller.state?.files[0].outcome).toBe("not_applied");
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "command",
			toolName: "run_check",
			isError: true,
			content: [{ type: "text", text: "TOOL_OUTCOME_UNKNOWN: interrupted" }],
			timestamp: 1,
		});
		expect(() => controller.assertExecutable()).toThrow("resolve-call command");
		expect(() => controller.reviewCall("invented")).toThrow("Unknown interrupted call");
		controller.reviewCall("command");
		expect(controller.assertExecutable().phase).toBe("executing");
	});

	it("rejects out-of-order items, fabricated evidence, and writes before approval", async () => {
		const { cwd, controller, files } = create();
		await expect(
			files
				.tools()
				.write.execute(
					"write",
					{ path: join(cwd, "a"), content: "bad" },
					undefined,
					undefined,
					harness.session.extensionRunner.createToolContext("write", undefined),
				),
		).rejects.toThrow("approved plan");
		approved(controller);
		expect(() => controller.startItem(1)).toThrow();
		expect(() => controller.completeItem(0, ["invented"])).toThrow("No successful evidence");
		await expect(
			files.tools().write.execute(
				"escape",
				{
					path: join(cwd, "..", "outside"),
					content: "bad",
				},
				undefined,
				undefined,
				harness.session.extensionRunner.createToolContext("escape", undefined),
			),
		).rejects.toThrow("outside the task workspace");
	});

	it("selects task state by branch and does not share approval across revisions", () => {
		const { manager, controller } = create();
		controller.submit({ title: "Fix", items: [{ title: "A", doneWhen: "A passes" }] });
		const pending = manager.getLeafId()!;
		controller.approve(1);
		manager.branch(pending);
		expect(controller.state?.phase).toBe("awaiting_approval");
		expect(() => controller.startItem(0)).toThrow("approved plan");
	});

	it("does not overwrite a file changed after the native edit read its original bytes", async () => {
		const { cwd, controller, files } = create();
		approved(controller);
		const path = join(cwd, "edit.txt");
		writeFileSync(path, "original");
		const assertExecutable = controller.assertExecutable.bind(controller);
		let calls = 0;
		vi.spyOn(controller, "assertExecutable").mockImplementation(() => {
			const state = assertExecutable();
			if (++calls === 2) writeFileSync(path, "human change");
			return state;
		});
		await expect(
			files
				.tools()
				.edit.execute(
					"edit-race",
					{ path, edits: [{ oldText: "original", newText: "fixed" }] },
					undefined,
					undefined,
					harness.session.extensionRunner.createToolContext("edit-race", undefined),
				),
		).rejects.toThrow("File changed before write");
		expect(readFileSync(path, "utf8")).toBe("human change");
		expect(controller.state?.files[0].outcome).toBe("conflict");
	});
	it("does not replace a failed required regression with a smaller successful check, including replay", async () => {
		const { cwd, manager, controller } = create();
		const checks = [
			{
				id: "regression",
				title: "Existing regressions",
				executable: process.execPath,
				args: ["-e", "process.exit(1)"],
			},
			{ id: "target", title: "New target", executable: process.execPath, args: ["-e", "process.exit(0)"] },
		];
		controller.submit({ title: "Fix", items: [{ title: "Change", doneWhen: "Both checks pass" }], checks });
		controller.approve(1);
		controller.startItem(0);
		for (const check of checks)
			await runTaskCheck(controller, cwd, check.id, check.executable, check.args, undefined, check.id);
		manager.appendMessage({
			role: "toolResult",
			toolName: "read",
			toolCallId: "read",
			content: [{ type: "text", text: "source" }],
			isError: false,
			timestamp: 1,
		});
		controller.completeItem(0, ["read"], "Inspected source");
		expect(() => controller.finish("done")).toThrow("Required check regression");
		manager.flush();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		const restored = new TaskPlanController(reopened);
		expect(restored.state?.checks[0].result?.passed).toBe(false);
		expect(() => restored.finish("done")).toThrow("Required check regression");
		reopened.close();
	});

	it("invalidates all required checks after a file change, while sequential checks preserve each other", async () => {
		const { cwd, controller, files } = create();
		const checks = ["A", "B"].map((id) => ({
			id,
			title: id,
			executable: process.execPath,
			args: ["-e", "process.exit(0)"],
		}));
		controller.submit({ title: "Fix", items: [{ title: "Change", doneWhen: "Both checks pass" }], checks });
		controller.approve(1);
		controller.startItem(0);
		for (const check of checks)
			await runTaskCheck(controller, cwd, `before-${check.id}`, check.executable, check.args, undefined, check.id);
		await files
			.tools()
			.write.execute(
				"change",
				{ path: join(cwd, "source.txt"), content: "new source" },
				undefined,
				undefined,
				harness.session.extensionRunner.createToolContext("change", undefined),
			);
		controller.completeItem(0, ["change"], "Source changed");
		await runTaskCheck(controller, cwd, "after-B", checks[1].executable, checks[1].args, undefined, "B");
		expect(() => controller.finish("done")).toThrow("Required check A");
		await runTaskCheck(controller, cwd, "after-A", checks[0].executable, checks[0].args, undefined, "A");
		controller.finish("Both checks passed after the change");
		expect(controller.state?.phase).toBe("completed");
	});

	it("rejects duplicate check IDs and changes to approved selectors", () => {
		const { controller } = create();
		const check = { id: "suite", title: "Suite", executable: process.execPath, args: ["test.mjs"] };
		const plan = { title: "Fix", items: [{ title: "Change", doneWhen: "Suite passes" }], checks: [check] };
		expect(() => controller.submit({ ...plan, checks: [check, check] })).toThrow("unique");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		expect(() => controller.startCheck("smaller", check.executable, ["test.mjs", "--only", "one"], "suite")).toThrow(
			"exact args",
		);
		expect(() => controller.startCheck("unknown", check.executable, check.args, "other")).toThrow("exact args");
		expect(controller.state?.checks[0].result).toBeUndefined();
	});
});
