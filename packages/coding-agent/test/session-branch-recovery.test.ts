import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it } from "vitest";
import { SessionExecution } from "../src/core/session-execution.ts";
import { loadEntriesFromFile, SessionManager } from "../src/core/session-manager.ts";
import { TaskFiles } from "../src/core/task-files.ts";
import { TaskPlanController } from "../src/core/task-plan.ts";
import {
	assertToolEffectsReviewed,
	pendingToolCalls,
	reviewToolInvocation,
	TOOL_EVENT,
} from "../src/core/tool-journal.ts";

describe("durable branch selection and fork recovery", () => {
	const roots: string[] = [];
	const managers: SessionManager[] = [];
	afterEach(() => {
		for (const manager of managers.splice(0)) manager.close();
		for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
	});
	function create() {
		const cwd = mkdtempSync(join(tmpdir(), "pi-branch-recovery-"));
		roots.push(cwd);
		const manager = SessionManager.create(cwd, cwd);
		managers.push(manager);
		return { manager, cwd };
	}
	function open(file: string) {
		const manager = SessionManager.open(file);
		managers.push(manager);
		return manager;
	}
	function seed() {
		const result = create();
		const a = result.manager.appendMessage({ role: "user", content: "A", timestamp: 1 });
		const b = result.manager.appendMessage({ role: "user", content: "B", timestamp: 2 });
		result.manager.flush();
		return { ...result, a, b, file: result.manager.getSessionFile()! };
	}
	it("persists a selection immediately without adding tree nodes or changing the existing prefix", () => {
		const { manager, a, b, file } = seed();
		const prefix = readFileSync(file);
		manager.branch(a);
		const reader = open(file); // No close or extra flush of the writer.
		expect(reader.getLeafId()).toBe(a);
		expect(reader.getBranch().map((entry) => entry.id)).toEqual([a]);
		expect(reader.getEntries().map((entry) => entry.id)).toEqual([a, b]);
		expect(reader.getTree()[0].children[0].entry.id).toBe(b);
		expect(reader.buildSessionContext().messages).toHaveLength(1);
		expect(readFileSync(file).subarray(0, prefix.length)).toEqual(prefix);
		expect(loadEntriesFromFile(file).at(-1)).toMatchObject({ type: "leaf", leafId: a, fromId: b });
		const next = manager.appendMessage({ role: "user", content: "C", timestamp: 3 });
		manager.flush();
		expect(open(file).getLeafId()).toBe(next);
		expect(manager.getEntry(next)?.parentId).toBe(a);
	});
	it("restores the selected branch after killing the selecting process without closing its manager", async () => {
		const { cwd } = create();
		const child = fork(fileURLToPath(new URL("./fixtures/branch-selection-crash.ts", import.meta.url)), [cwd], {
			execArgv: ["--import", new URL("../src/experimental/source-resolver.ts", import.meta.url).href],
			silent: true,
		});
		let stderr = "";
		child.stderr?.on("data", (chunk) => {
			stderr += String(chunk);
		});
		try {
			const saved = await new Promise<{ file: string; selected: string }>((resolve, reject) => {
				child.once("message", resolve);
				child.once("error", reject);
				child.once("exit", () => reject(new Error(stderr || "Selector exited before persisting selection")));
			});
			const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill("SIGKILL");
			await exited;
			const restored = open(saved.file);
			expect(restored.getLeafId()).toBe(saved.selected);
			expect(new SessionExecution(restored).recover()).toBe(false);
		} finally {
			if (child.exitCode === null && child.signalCode === null) {
				const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
				child.kill("SIGKILL");
				await exited;
			}
		}
	}, 15_000);
	it("persists root selection and lets a subsequent message start a separate root", () => {
		const { manager, file } = seed();
		manager.resetLeaf();
		expect(open(file).getLeafId()).toBeNull();
		expect(open(file).buildSessionContext().messages).toEqual([]);
		const next = manager.appendMessage({ role: "user", content: "New root", timestamp: 3 });
		manager.flush();
		expect(open(file).getEntry(next)?.parentId).toBeNull();
	});
	it("copies the selected branch position when forking a file that contains several branches", () => {
		const { manager, file, a, cwd } = seed();
		manager.branch(a);
		const fork = SessionManager.forkFrom(file, cwd, cwd);
		managers.push(fork);
		expect(fork.getLeafId()).toBe(a);
		expect(fork.getHeader()?.fork).toMatchObject({ sessionId: manager.getSessionId(), leafId: a });
		expect(fork.buildSessionContext().messages).toHaveLength(1);
	});
	it("persists a branch summary and rejects a writer based on an older selection snapshot", () => {
		const { manager, file, a } = seed();
		const stale = open(file);
		const summary = manager.branchWithSummary(a, "Previous path");
		expect(open(file).getLeafId()).toBe(summary);
		manager.close();
		expect(() => stale.branch(a)).toThrow("changed since it was read");
	});
	it.each(["missing", "version"])("rejects a %s selection without repairing or rewriting it", (kind) => {
		const { manager, file, a, b } = seed();
		manager.close();
		appendFileSync(
			file,
			`${JSON.stringify({
				type: "leaf",
				version: kind === "version" ? 99 : 1,
				leafId: kind === "missing" ? "missing" : a,
				fromId: b,
				sessionId: manager.getSessionId(),
				timestamp: new Date().toISOString(),
			})}\n`,
		);
		const before = readFileSync(file);
		expect(() => open(file)).toThrow(/leaf selection|Leaf selection/);
		expect(readFileSync(file)).toEqual(before);
	});
	it.each(["same-file", "new-session", "cross-project"] as const)(
		"requires review of an unstarted inherited write in a %s fork even if the source later executes it",
		(mode) => {
			const { manager, cwd } = create();
			const controller = new TaskPlanController(manager);
			controller.create("Fix code");
			controller.submit({ title: "Fix", items: [{ title: "Write", doneWhen: "Validated" }] });
			controller.approve(1);
			controller.startItem(0);
			const execution = new SessionExecution(manager);
			execution.startTurn();
			execution.startStep();
			const request = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "old" })]));
			execution.observeMessage(manager.getEntry(request)!);
			manager.flush();
			const originalFile = manager.getSessionFile()!;
			const originalId = manager.getSessionId();
			let target: SessionManager;
			if (mode === "new-session") {
				manager.createBranchedSession(request);
				target = manager;
			} else if (mode === "cross-project") {
				const otherProject = join(cwd, "other-project");
				mkdirSync(otherProject);
				target = SessionManager.forkFrom(originalFile, otherProject, cwd);
				managers.push(target);
			} else {
				execution.beforeTool("old");
				writeFileSync(join(cwd, "effect"), "once");
				manager.branch(request);
				target = manager;
			}
			if (mode !== "same-file") {
				if (mode === "cross-project") manager.close();
				const source = open(originalFile);
				const originalExecution = new SessionExecution(source);
				originalExecution.beforeTool("old");
				writeFileSync(join(cwd, "effect"), "once");
				source.close();
				unlinkSync(originalFile); // Fork recovery must not depend on this file remaining accessible.
			}
			new SessionExecution(target).recover();
			const result = target.buildSessionContext().messages.find((message) => message.role === "toolResult");
			expect(result).toMatchObject({
				details: {
					recovery: {
						code: "TOOL_NOT_STARTED",
						cause: "forked",
						origin: { sessionId: originalId, leafId: request },
					},
				},
			});
			expect(target.getLeafEntry()).toMatchObject({ data: { type: "turn/end", reason: "forked" } });
			expect(pendingToolCalls(target.getBranch()).map((call) => call.callId)).toEqual(["old"]);
			expect(() => new TaskPlanController(target).assertExecutable()).toThrow("resolve-call old");
			expect(() => assertToolEffectsReviewed(target)).toThrow("resolve-call old");
			expect(reviewToolInvocation(target, "old")).toBe(true);
			expect(() => new TaskPlanController(target).assertExecutable()).not.toThrow();
			const file = target.getSessionFile()!;
			target.close();
			const reopened = open(file);
			expect(new SessionExecution(reopened).recover()).toBe(false);
			expect(pendingToolCalls(reopened.getBranch())).toEqual([]);
			expect(readFileSync(join(cwd, "effect"), "utf8")).toBe("once");
		},
	);
	it("does not turn an ordinary crash's NOT_STARTED into a fork review requirement", () => {
		const { manager } = create();
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "not-started" })]));
		execution.observeMessage(manager.getEntry(id)!);
		execution.recover();
		expect(pendingToolCalls(manager.getBranch())).toEqual([]);
		expect(manager.getLeafEntry()).toMatchObject({ data: { reason: "interrupted" } });
	});
	it.each([false, true])("retains the fork gate through every repair prefix (recorded start=%s)", (started) => {
		const { manager, cwd } = create();
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const request = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "pending" })]));
		execution.observeMessage(manager.getEntry(request)!);
		if (started) execution.beforeTool("pending");
		const cut = manager.getLeafId()!;
		manager.appendCustomEntry("later");
		manager.branch(cut);
		const prefix = loadEntriesFromFile(manager.getSessionFile()!);
		const before = manager.getEntryCount();
		new SessionExecution(manager).recover();
		const closers = manager.getEntries().slice(before);
		for (let count = 0; count <= closers.length; count++) {
			const file = join(cwd, `repair-${count}.jsonl`);
			writeFileSync(
				file,
				`${[...prefix, ...closers.slice(0, count)].map((entry) => JSON.stringify(entry)).join("\n")}\n`,
			);
			const restored = open(file);
			new SessionExecution(restored).recover();
			expect(() => assertToolEffectsReviewed(restored)).toThrow("resolve-call pending");
			expect(
				restored.getEntries().filter((entry) => entry.type === "message" && entry.message.role === "toolResult"),
			).toHaveLength(1);
			restored.close();
		}
	});
	it("retains provenance when a label at the fork cut is rebuilt in the new session", () => {
		const { manager } = create();
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const request = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "pending" })]));
		execution.observeMessage(manager.getEntry(request)!);
		const label = manager.appendLabelChange(request, "cut");
		manager.createBranchedSession(label);
		new SessionExecution(manager).recover();
		expect(manager.buildSessionContext().messages.at(-1)).toMatchObject({
			details: { recovery: { cause: "forked", origin: { leafId: label } } },
		});
		expect(() => assertToolEffectsReviewed(manager)).toThrow("resolve-call pending");
		reviewToolInvocation(manager, "pending");
		const next = new SessionExecution(manager);
		next.startTurn();
		next.startStep();
		const newRequest = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "new" })]));
		next.observeMessage(manager.getEntry(newRequest)!);
		next.recover();
		expect(manager.buildSessionContext().messages.at(-1)).toMatchObject({
			details: { recovery: { cause: "interrupted" } },
		});
		expect(pendingToolCalls(manager.getBranch())).toEqual([]);
	});
	it("keeps a durably classified read-only inherited call outside the additional fork gate", () => {
		const { manager } = create();
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const id = manager.appendMessage(fauxAssistantMessage([fauxToolCall("read", {}, { id: "read" })]));
		execution.observeMessage(manager.getEntry(id)!);
		const cut = manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "read",
			callId: "read",
			toolName: "read",
			effect: "read",
			allowed: true,
			input: {},
		});
		manager.appendCustomEntry("later");
		manager.branch(cut);
		new SessionExecution(manager).recover();
		expect(pendingToolCalls(manager.getBranch())).toEqual([]);
	});
	it.each([false, true])("does not let file reconciliation replace fork inspection (applied=%s)", async (applied) => {
		const { manager, cwd } = create();
		const controller = new TaskPlanController(manager);
		controller.create("Fix");
		controller.submit({ title: "Fix", items: [{ title: "Write", doneWhen: "Validated" }] });
		controller.approve(1);
		controller.startItem(0);
		const execution = new SessionExecution(manager);
		execution.startTurn();
		execution.startStep();
		const request = manager.appendMessage(fauxAssistantMessage([fauxToolCall("write", {}, { id: "pending" })]));
		execution.observeMessage(manager.getEntry(request)!);
		execution.beforeTool("pending");
		const path = join(cwd, "target");
		controller.fileIntent({
			id: "file",
			callId: "pending",
			path,
			before: null,
			expected: createHash("sha256").update("fixed").digest("hex"),
		});
		const cut = manager.getLeafId()!;
		manager.appendCustomEntry("later");
		manager.branch(cut);
		if (applied) writeFileSync(path, "fixed");
		new SessionExecution(manager).recover();
		await new TaskFiles(controller, cwd).reconcile();
		expect(controller.state?.files[0].outcome).toBe(applied ? "applied" : "not_applied");
		expect(() => controller.assertExecutable()).toThrow("resolve-call pending");
		expect(() => assertToolEffectsReviewed(manager, ["pending"])).toThrow("resolve-call pending");
		controller.reviewCall("pending");
		expect(() => controller.assertExecutable()).not.toThrow();
		expect(pendingToolCalls(manager.getBranch())).toEqual([]);
	});
});
