import { fork } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXECUTION_EVENT, SessionExecution } from "../src/core/session-execution.ts";
import { loadEntriesFromFile, SessionManager } from "../src/core/session-manager.ts";

describe("session execution persistence and recovery", () => {
	const directories: string[] = [];
	const managers: SessionManager[] = [];
	afterEach(() => {
		vi.restoreAllMocks();
		for (const manager of managers.splice(0)) manager.close();
		for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
	});

	function create() {
		const directory = mkdtempSync(join(tmpdir(), "pi-execution-"));
		directories.push(directory);
		const manager = SessionManager.create(directory, directory);
		managers.push(manager);
		return { directory, manager, execution: new SessionExecution(manager) };
	}

	function request(manager: SessionManager, execution: SessionExecution) {
		execution.startTurn();
		execution.startStep();
		manager.appendMessage({ role: "user", content: "fix", timestamp: 1 });
		const id = manager.appendMessage(
			fauxAssistantMessage([
				fauxToolCall("write", { path: "a.ts", content: "fixed" }, { id: "a" }),
				fauxToolCall("read", { path: "a.ts" }, { id: "b" }),
			]),
		);
		execution.observeMessage(manager.getEntry(id)!);
	}

	it("flush materializes state-only sessions and batches keep the tree order", () => {
		const { manager } = create();
		const ids = manager.appendEntriesBatch([
			{ type: "custom", customType: "task", data: { id: 1 } },
			{ type: "custom", customType: "plan", data: { id: 2 } },
		]);
		expect(existsSync(manager.getSessionFile()!)).toBe(false);
		manager.flush();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		expect(reopened.getBranch().map((entry) => entry.id)).toEqual(ids);
		expect(reopened.getEntry(ids[1])?.parentId).toBe(ids[0]);
		expect(reopened.buildSessionContext().messages).toEqual([]);
	});

	it("repairs only unanswered requests, distinguishes started calls, and is idempotent", () => {
		const { manager, execution } = create();
		request(manager, execution);
		execution.beforeTool("a");
		manager.close();
		const reopened = SessionManager.open(manager.getSessionFile()!);
		managers.push(reopened);
		const recovery = new SessionExecution(reopened);
		expect(recovery.recover()).toBe(true);
		const messages = reopened.buildSessionContext().messages;
		const results = messages.filter((message) => message.role === "toolResult");
		expect(results.map((message) => message.toolCallId)).toEqual(["a", "b"]);
		expect(results[0].content).toEqual([
			expect.objectContaining({ text: expect.stringContaining("TOOL_OUTCOME_UNKNOWN") }),
		]);
		expect(results[1].content).toEqual([
			expect.objectContaining({ text: expect.stringContaining("TOOL_NOT_STARTED") }),
		]);
		const count = reopened.getEntryCount();
		expect(recovery.recover()).toBe(false);
		expect(reopened.getEntryCount()).toBe(count);
		expect(SessionManager.open(manager.getSessionFile()!).getEntryCount()).toBe(count);
		expect(reopened.getLeafEntry()).toMatchObject({ data: { type: "turn/end", reason: "interrupted" } });
	});

	it("keeps completed results and repairs only the selected branch", () => {
		const { manager, execution } = create();
		request(manager, execution);
		execution.beforeTool("a");
		const result = manager.appendMessage({
			role: "toolResult",
			toolCallId: "a",
			toolName: "write",
			content: [{ type: "text", text: "ok" }],
			isError: false,
			timestamp: 2,
		});
		execution.observeMessage(manager.getEntry(result)!);
		const branchPoint = manager.getLeafId()!;
		expect(new SessionExecution(manager).recover()).toBe(true);
		const otherLeaf = manager.getLeafId()!;
		manager.branch(branchPoint);
		expect(new SessionExecution(manager).recover()).toBe(true);
		const results = manager.buildSessionContext().messages.filter((message) => message.role === "toolResult");
		expect(results.map((message) => message.toolCallId)).toEqual(["a", "b"]);
		expect(results[0].isError).toBe(false);
		expect(manager.getBranch().some((entry) => entry.id === otherLeaf)).toBe(false);
	});

	it("drops a torn multibyte tail before appending recovery and preserves complete history", () => {
		const { manager, execution } = create();
		request(manager, execution);
		execution.beforeTool("a");
		const file = manager.getSessionFile()!;
		const prefix = readFileSync(file);
		manager.close();
		appendFileSync(file, Buffer.concat([Buffer.from('{"partial":"'), Buffer.from("中").subarray(0, 2)]));
		const reopened = SessionManager.open(file);
		managers.push(reopened);
		expect(readFileSync(file).length).toBeGreaterThan(prefix.length);
		new SessionExecution(reopened).recover();
		expect(readFileSync(file).subarray(0, prefix.length)).toEqual(prefix);
		expect(loadEntriesFromFile(file).length).toBe(reopened.getEntryCount() + 1);
	});

	it("rolls back batch memory on serialization failure without changing disk or branch", () => {
		const { manager } = create();
		manager.appendMessage({ role: "user", content: "hello", timestamp: 1 });
		manager.flush();
		const leaf = manager.getLeafId();
		const before = readFileSync(manager.getSessionFile()!);
		const cyclic: { self?: unknown } = {};
		cyclic.self = cyclic;
		expect(() =>
			manager.appendEntriesBatch([
				{ type: "custom", customType: "first" },
				{ type: "custom", customType: "invalid", data: cyclic },
			]),
		).toThrow();
		expect(manager.getLeafId()).toBe(leaf);
		expect(readFileSync(manager.getSessionFile()!)).toEqual(before);
	});

	it("surfaces flush failures and can retry without duplicating repair results", () => {
		const { manager, execution } = create();
		request(manager, execution);
		execution.beforeTool("a");
		const recovery = new SessionExecution(manager);
		const flush = vi.spyOn(manager, "flush").mockImplementationOnce(() => {
			throw new Error("disk unavailable");
		});
		expect(() => recovery.recover()).toThrow("disk unavailable");
		flush.mockRestore();
		expect(recovery.recover()).toBe(false);
		manager.flush();
		expect(manager.buildSessionContext().messages.filter((message) => message.role === "toolResult")).toHaveLength(2);
	});

	it("rejects malformed owned event payloads instead of guessing execution state", () => {
		const { manager } = create();
		manager.appendCustomEntry(EXECUTION_EVENT, { type: "step/start", turn: 0, step: "bad" });
		expect(() => new SessionExecution(manager)).toThrow("Invalid execution step");
	});

	it("recovers a killed process without repeating an already performed side effect", async () => {
		const { directory } = create();
		const child = fork(fileURLToPath(new URL("./fixtures/execution-crash.ts", import.meta.url)), [directory], {
			execArgv: ["--import", new URL("../src/experimental/source-resolver.ts", import.meta.url).href],
			silent: true,
		});
		let stderr = "";
		child.stderr?.on("data", (chunk) => {
			stderr += chunk;
		});
		try {
			const file = await new Promise<string>((resolve, reject) => {
				child.once("message", (message: { file: string }) => resolve(message.file));
				child.once("error", reject);
				child.once("exit", (code) => reject(new Error(`Crash fixture exited ${code}: ${stderr}`)));
			});
			const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill("SIGKILL");
			await exited;
			const manager = SessionManager.open(file);
			managers.push(manager);
			expect(new SessionExecution(manager).recover()).toBe(true);
			expect(readFileSync(join(directory, "effect.txt"), "utf8")).toBe("once\n");
			expect(manager.buildSessionContext().messages.at(-1)).toMatchObject({ role: "toolResult", isError: true });
			manager.close();
			const reopened = SessionManager.open(file);
			managers.push(reopened);
			expect(new SessionExecution(reopened).recover()).toBe(false);
		} finally {
			if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
		}
	});
});
