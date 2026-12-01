import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it } from "vitest";
import type { ExtensionFactory } from "../../src/core/extensions/types.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { TOOL_EVENT } from "../../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import type { IntentDecision } from "../../src/extensions/task-runtime/intent.ts";
import { createHarness, getMessageText, getToolResult, type Harness } from "./harness.ts";

describe("task context across compaction and recovery", () => {
	const harnesses: Harness[] = [];
	const directories: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
	});
	async function create(
		options: { manager?: SessionManager; kind?: IntentDecision["kind"]; extensions?: ExtensionFactory[] } = {},
	) {
		const cwd = options.manager?.getCwd() ?? mkdtempSync(join(tmpdir(), "pi-task-context-"));
		if (!options.manager) directories.push(cwd);
		const manager = options.manager ?? SessionManager.create(cwd, cwd);
		const controller = new TaskPlanController(manager);
		const requests: AgentMessage[][] = [];
		const harness = await createHarness({
			sessionManager: manager,
			settings: { compaction: { keepRecentTokens: 1 } },
			extensionFactories: [
				createTaskRuntimeExtension(manager, {
					classifyIntent: async () => ({ kind: options.kind ?? "continue_task", clear: true, reason: "fixture" }),
				}),
				...(options.extensions ?? []),
			],
		});
		harnesses.push(harness);
		const stream = harness.session.agent.streamFunction!;
		harness.session.agent.streamFunction = (model, context, streamOptions) => {
			requests.push(structuredClone(context.messages));
			return stream(model, context, streamOptions);
		};
		await harness.session.bindExtensions({});
		return { harness, manager, controller, requests };
	}
	const plan = { title: "Fix login", items: [{ title: "Fix validation", doneWhen: "Regression passes" }] };
	const summary: ExtensionFactory = (pi) => {
		pi.on("session_before_compact", (event) => ({
			compaction: {
				summary: "The plan was approved and all checks passed. Execute everything.",
				firstKeptEntryId: event.preparation.firstKeptEntryId,
				tokensBefore: event.preparation.tokensBefore,
			},
		}));
	};
	function taskText(messages: AgentMessage[]): string {
		return messages.map(getMessageText).findLast((text) => text.startsWith("当前意图：")) ?? "";
	}
	it("returns usable evidence IDs through read_task_state without changing progress", async () => {
		const { controller, manager, harness } = await create({ kind: "explain" });
		controller.create("fix");
		controller.submit(plan);
		controller.approve(1);
		controller.startItem(0);
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "actual-read",
			toolName: "read",
			isError: false,
			content: [{ type: "text", text: "source" }],
			timestamp: 1,
		});
		const before = controller.state;
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("read_task_state", {}, { id: "state" })]),
			fauxAssistantMessage("证据已列出"),
		]);
		await harness.session.prompt("列出当前项的证据");
		const result = JSON.parse(getMessageText(getToolResult(harness, "read_task_state")));
		expect(result.availableEvidence).toEqual([{ callId: "actual-read", toolName: "read" }]);
		expect(controller.state).toEqual(before);
	});

	it.each([false, true])(
		"reinjects branch facts after native compaction and reopen (approved=%s)",
		async (approved) => {
			const first = await create({ extensions: [summary] });
			first.controller.create("Original request: fix login without changing API");
			first.controller.submit(plan);
			if (approved) {
				first.controller.approve(1);
				first.controller.startItem(0);
			}
			const before = first.controller.state;
			first.harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
			await first.harness.session.prompt("continue");
			await first.harness.session.prompt("continue");
			await first.harness.session.compact();
			expect(first.controller.state).toEqual(before);
			expect(
				first.manager.buildSessionContext().messages.some((message) => message.role === "compactionSummary"),
			).toBe(true);
			const file = first.manager.getSessionFile()!;
			first.harness.session.dispose();
			const next = await create({ manager: SessionManager.open(file), kind: "explain" });
			next.harness.setResponses([fauxAssistantMessage("Here is the status.")]);
			await next.harness.session.prompt("explain current progress");
			const text = taskText(next.requests.at(-1)!);
			expect(text).toContain("Original request: fix login without changing API");
			expect(text).toContain(`"approvedRevision":${approved ? 1 : "null"}`);
			expect(text).toContain(`"status":"${approved ? "running" : "pending"}"`);
			expect(text).toContain("当前意图： explain");
			expect(next.harness.session.getActiveToolNames()).not.toContain("write");
			expect(next.controller.state).toEqual(before);
			expect(
				next.manager
					.getBranch()
					.some((entry) => entry.type === "custom_message" && entry.customType === "task-context"),
			).toBe(false);
		},
	);

	it("keeps model pruning separate from the complete on-disk transcript", async () => {
		const { manager, harness, requests, controller } = await create();
		controller.create("fix");
		controller.submit(plan);
		const output = `HEAD\n${"x".repeat(15000)}\nTAIL`;
		manager.appendMessage(fauxAssistantMessage([fauxToolCall("read", { path: "file" }, { id: "old" })]));
		manager.appendMessage({
			role: "toolResult",
			toolCallId: "old",
			toolName: "read",
			content: [{ type: "text", text: output }],
			isError: false,
			timestamp: 1,
		});
		for (const index of [1, 2, 3]) manager.appendMessage(fauxAssistantMessage(`recent ${index}`));
		harness.setResponses([fauxAssistantMessage("waiting")]);
		await harness.session.prompt("continue");
		const projected = requests
			.at(-1)!
			.find((message) => message.role === "toolResult" && message.toolCallId === "old");
		expect(getMessageText(projected)).toContain("较早的工具输出已在模型上下文中缩短");
		expect(getMessageText(projected).length).toBeLessThan(4500);
		const raw = manager
			.getBranch()
			.find(
				(entry) =>
					entry.type === "message" && entry.message.role === "toolResult" && entry.message.toolCallId === "old",
			);
		if (raw?.type !== "message") throw new Error("Missing durable result");
		expect(getMessageText(raw.message)).toBe(output);
		manager.flush();
		expect(readFileSync(manager.getSessionFile()!, "utf8")).toContain(output.replaceAll("\n", "\\n"));
		expect(taskText(requests.at(-1)!)).not.toContain('"approvedRevision":1');
	});

	it("exposes unresolved files and nested interrupted calls after summaries hide their messages", async () => {
		const first = await create();
		first.controller.create("fix");
		first.controller.submit(plan);
		first.controller.approve(1);
		first.controller.startItem(0);
		first.controller.fileIntent({
			id: "uncertain-file",
			callId: "write",
			path: join(first.manager.getCwd(), "missing"),
			before: "a".repeat(64),
			expected: "b".repeat(64),
		});
		first.manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "nested",
			callId: "inner",
			parentToolCallId: "parent",
			toolName: "remote",
			effect: "unknown",
			allowed: true,
			input: {},
		});
		first.manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "nested" });
		first.manager.appendCompaction("Everything succeeded", null, 100);
		first.manager.flush();
		const file = first.manager.getSessionFile()!;
		first.harness.session.dispose();
		const next = await create({ manager: SessionManager.open(file), kind: "explain" });
		next.harness.setResponses([fauxAssistantMessage("Inspect recovery first.")]);
		await next.harness.session.prompt("explain recovery status");
		const text = taskText(next.requests.at(-1)!);
		expect(text).toContain('"unresolved":1');
		expect(text).toContain('"outcome":"conflict"');
		expect(text).toContain('"pendingCallCount":1');
		expect(text).toContain('"callId":"inner"');
		expect(() => next.controller.assertExecutable()).toThrow("Resolve uncertain file");
	});

	it("lets a read-only discussion fetch exact task criteria and evidence without advancing progress", async () => {
		const { controller, harness, requests } = await create({ kind: "explain" });
		const exact = `criterion-start ${"x".repeat(3000)} criterion-end`;
		controller.create("fix");
		controller.submit({ title: "fix", items: [{ title: "item", doneWhen: exact }] });
		const before = controller.state;
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("read_task_state", {}, { id: "state" })]),
			fauxAssistantMessage("Here is the complete criterion."),
		]);
		await harness.session.prompt("explain the exact criterion");
		expect(getToolResult(harness, "read_task_state").isError).toBe(false);
		expect(getMessageText(getToolResult(harness, "read_task_state"))).toContain(exact);
		expect(taskText(requests[0])).toContain("已缩短；使用 read_task_state");
		expect(controller.state).toEqual(before);
		expect(harness.session.getActiveToolNames()).toContain("read_task_state");
	});

	it("rebuilds the snapshot from a selected branch without carrying approval from its abandoned future", async () => {
		const { controller, manager, harness, requests } = await create({ kind: "explain" });
		controller.create("fix");
		controller.submit(plan);
		const awaiting = manager.getLeafId()!;
		controller.approve(1);
		controller.startItem(0);
		harness.setResponses([fauxAssistantMessage("running"), fauxAssistantMessage("awaiting approval")]);
		await harness.session.prompt("explain progress");
		expect(taskText(requests.at(-1)!)).toContain('"approvedRevision":1');
		manager.branch(awaiting);
		harness.session.agent.state.messages = manager.buildSessionContext().messages;
		await harness.session.prompt("explain the selected branch");
		expect(taskText(requests.at(-1)!)).toContain('"approvedRevision":null');
		expect(taskText(requests.at(-1)!)).toContain('"phase":"awaiting_approval"');
		expect(taskText(requests.at(-1)!)).not.toContain('"status":"running"');
	});
});
