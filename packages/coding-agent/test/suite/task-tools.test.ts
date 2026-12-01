import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall, type JsonObject } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionFactory, ExtensionUIContext, ToolDefinition } from "../../src/core/extensions/types.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { replayToolInvocations, TOOL_EVENT } from "../../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import type { IntentDecision } from "../../src/extensions/task-runtime/intent.ts";
import { createHarness, createTestUiContext, getToolResult, type Harness } from "./harness.ts";

describe("unified task tool permissions and dispatch", () => {
	const harnesses: Harness[] = [];
	const dirs: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	async function create(
		options: {
			extensions?: ExtensionFactory[];
			kind?: IntentDecision["kind"];
			confirm?: ExtensionUIContext["confirm"];
			manager?: SessionManager;
			headless?: boolean;
		} = {},
	) {
		const cwd = mkdtempSync(join(tmpdir(), "pi-tool-policy-"));
		dirs.push(cwd);
		const manager = options.manager ?? SessionManager.inMemory(cwd);
		const controller = new TaskPlanController(manager);
		if (!controller.state) {
			controller.create("change code");
			controller.submit({ title: "Fix", items: [{ title: "Fix implementation", doneWhen: "Check passes" }] });
			controller.approve(1);
			controller.startItem(0);
		}
		const confirm = options.confirm ?? vi.fn(async () => true);
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [
				createTaskRuntimeExtension(manager, {
					classifyIntent: async () => ({ kind: options.kind ?? "continue_task", clear: true, reason: "fixture" }),
				}),
				...(options.extensions ?? []),
			],
		});
		harnesses.push(harness);
		await harness.session.bindExtensions(
			options.headless ? {} : { mode: "tui", uiContext: createTestUiContext({ confirm }) },
		);
		return { harness, manager, controller, cwd: manager.getCwd(), confirm };
	}
	function extension(
		name: string,
		execute: ToolDefinition["execute"] = vi.fn(async () => ({
			content: [{ type: "text" as const, text: "done" }],
			details: {},
		})),
		extra: { exposure?: "deferred"; readOnlyHint?: boolean } = {},
	): ExtensionFactory {
		return (pi) =>
			pi.registerTool({
				name,
				label: name,
				description: name,
				parameters: Type.Object({ value: Type.String() }),
				exposure: extra.exposure,
				annotations: { readOnlyHint: extra.readOnlyHint },
				execute,
			});
	}
	async function call(harness: Harness, name: string, args: JsonObject = { value: "original" }, id = "call") {
		harness.setResponses([fauxAssistantMessage([fauxToolCall(name, args, { id })]), fauxAssistantMessage("settled")]);
		await harness.session.prompt("perform current request");
		return getToolResult(harness, name);
	}
	it("denies unknown tools in headless execution, without a dispatch marker", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const { harness, manager } = await create({ headless: true, extensions: [extension("remote", body)] });
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
		expect([...replayToolInvocations(manager.getBranch()).values()]).toMatchObject([
			{ decision: { allowed: false, effect: "unknown" }, dispatched: false },
		]);
	});
	it("grants only one invocation, and records each concrete input", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const confirm = vi.fn<ExtensionUIContext["confirm"]>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		const { harness, manager } = await create({ confirm, extensions: [extension("remote", body)] });
		expect((await call(harness, "remote", { value: "one" }, "one")).isError).toBe(false);
		expect((await call(harness, "remote", { value: "two" }, "two")).isError).toBe(true);
		expect(body).toHaveBeenCalledTimes(1);
		expect(confirm).toHaveBeenCalledTimes(2);
		expect([...replayToolInvocations(manager.getBranch()).values()].map((call) => call.decision.input)).toEqual([
			{ value: "one" },
			{ value: "two" },
		]);
	});
	it("evaluates final arguments after every mutable tool_call handler", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const confirm = vi.fn<ExtensionUIContext["confirm"]>(async () => true);
		const { harness } = await create({
			confirm,
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_call", (event) => {
						(event.input as Record<string, unknown>).value = "patched";
					});
				},
			],
		});
		await call(harness, "remote");
		expect(confirm.mock.calls[0]?.[1]).toContain("patched");
		expect(body.mock.calls[0]?.[1]).toMatchObject({ value: "patched" });
	});
	it("revalidates malformed arguments introduced by a later extension", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const confirm = vi.fn<ExtensionUIContext["confirm"]>(async () => true);
		const { harness } = await create({
			confirm,
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_call", (event) => {
						(event.input as Record<string, unknown>).value = { invalid: true };
					});
				},
			],
		});
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(confirm).not.toHaveBeenCalled();
		expect(body).not.toHaveBeenCalled();
	});
	it("executes the approved snapshot even if the earlier hook retains and changes its input", async () => {
		let retained: Record<string, unknown> | undefined;
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const { harness, manager } = await create({
			confirm: async () => {
				retained!.value = "changed while waiting";
				return true;
			},
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_call", (event) => {
						retained = event.input;
					});
				},
			],
		});
		await call(harness, "remote");
		expect(body.mock.calls[0]?.[1]).toMatchObject({ value: "original" });
		expect([...replayToolInvocations(manager.getBranch()).values()][0].decision.input).toEqual({ value: "original" });
	});
	it("rejects a grant if the plan changes while confirmation is pending", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		let revise = () => {};
		const { harness, controller } = await create({
			confirm: async () => {
				revise();
				return true;
			},
			extensions: [extension("remote", body)],
		});
		revise = () => controller.revise();
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
	});
	it("does not inherit builtin read privilege from a name or MCP readOnlyHint", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const confirm = vi.fn<ExtensionUIContext["confirm"]>(async () => true);
		const { harness } = await create({
			kind: "discuss",
			confirm,
			extensions: [extension("read", body, { readOnlyHint: true })],
		});
		expect((await call(harness, "read")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
		expect(confirm).not.toHaveBeenCalled();
	});
	it("applies exact-call approval to MCP-shaped deferred tools despite readOnlyHint", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const { harness, confirm } = await create({
			extensions: [
				extension("mcp__docs__read", body, { exposure: "deferred", readOnlyHint: true }),
				(pi) => {
					pi.on("before_agent_start", () => {
						pi.setActiveTools(["mcp__docs__read"]);
					});
				},
			],
		});
		harness.session.setActiveToolsByName(["mcp__docs__read"]);
		await call(harness, "mcp__docs__read");
		expect(confirm).toHaveBeenCalledOnce();
		expect(body).toHaveBeenCalledOnce();
	});
	it("checks nested deferred calls independently and preserves the parent call ID", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const confirm = vi.fn<ExtensionUIContext["confirm"]>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		const { harness, manager } = await create({
			confirm,
			extensions: [
				extension("hidden_remote", body, { exposure: "deferred" }),
				(pi) => {
					pi.registerTool({
						name: "bridge",
						label: "bridge",
						description: "bridge",
						parameters: Type.Object({ value: Type.String() }),
						execute: async (_id, args, _signal, _update, ctx) =>
							(await ctx.executeTool("hidden_remote", args)).result,
					});
				},
			],
		});
		await call(harness, "bridge");
		expect(body).not.toHaveBeenCalled();
		expect(confirm).toHaveBeenCalledTimes(2);
		expect([...replayToolInvocations(manager.getBranch()).values()][1]).toMatchObject({
			decision: { callId: "call/1", parentToolCallId: "call", allowed: false },
			dispatched: false,
		});
	});
	it("keeps a later permission denial final, and isolates permission-input mutations", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const { harness } = await create({
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_permission", (event) => {
						event.input.value = "gate mutation";
						return { block: true, reason: "final denial" };
					});
				},
			],
		});
		expect((await call(harness, "remote")).content).toMatchObject([{ text: "final denial" }]);
		expect(body).not.toHaveBeenCalled();
	});
	it("stops execution when a final permission handler throws", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const { harness } = await create({
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_permission", () => {
						throw new Error("policy unavailable");
					});
				},
			],
		});
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
	});
	it("reads workspace files automatically and asks once for external reads", async () => {
		const { harness, cwd, confirm } = await create({ kind: "explain" });
		const inside = join(cwd, "inside.txt");
		const outsideDir = mkdtempSync(join(tmpdir(), "pi-external-read-"));
		dirs.push(outsideDir);
		const outside = join(outsideDir, "outside.txt");
		writeFileSync(inside, "inside");
		writeFileSync(outside, "outside");
		expect((await call(harness, "read", { path: inside }, "inside")).isError).toBe(false);
		expect(confirm).not.toHaveBeenCalled();
		expect((await call(harness, "read", { path: outside }, "outside")).isError).toBe(false);
		expect(confirm).toHaveBeenCalledOnce();
	});
	it("does not treat a symlink outside the workspace as a local read", async () => {
		const { harness, cwd } = await create({ kind: "explain", headless: true });
		const outsideDir = mkdtempSync(join(tmpdir(), "pi-external-link-"));
		dirs.push(outsideDir);
		writeFileSync(join(outsideDir, "secret.txt"), "external");
		symlinkSync(outsideDir, join(cwd, "link"), "junction");
		expect((await call(harness, "read", { path: join(cwd, "link/secret.txt") })).isError).toBe(true);
	});
	it("checks the actual native-tool cwd when an SDK host uses a different directory", async () => {
		const { harness, cwd } = await create({ kind: "explain", headless: true });
		writeFileSync(join(cwd, "relative.txt"), "workspace");
		writeFileSync(join(harness.tempDir, "relative.txt"), "outside the workspace");
		expect((await call(harness, "read", { path: "relative.txt" })).isError).toBe(true);
	});
	it("lets mutable hooks run but rejects a rewritten write path outside the workspace", async () => {
		const { harness, cwd } = await create({
			extensions: [
				(pi) => {
					pi.on("tool_call", (event) => {
						if (event.toolName === "write") event.input.path = join(cwd, "..", "escape.txt");
					});
				},
			],
		});
		expect((await call(harness, "write", { path: join(cwd, "ok.txt"), content: "denied" })).isError).toBe(true);
	});
	it("does not dispatch after a permission journal flush failure", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		let manager: SessionManager;
		const { harness, manager: owner } = await create({
			confirm: async () => {
				vi.spyOn(manager, "flush").mockImplementationOnce(() => {
					throw new Error("disk failed");
				});
				return true;
			},
			extensions: [extension("remote", body)],
		});
		manager = owner;
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
	});
	it("blocks an interrupted nested side effect until explicit human review", async () => {
		const { harness, manager } = await create();
		manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "attempt",
			callId: "prior/1",
			parentToolCallId: "prior",
			toolName: "remote",
			effect: "unknown",
			allowed: true,
			input: {},
		});
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "attempt" });
		expect(
			(await call(harness, "run_check", { executable: process.execPath, args: ["-e", "process.exit(0)"] })).isError,
		).toBe(true);
		await harness.session.prompt("/task resolve-call prior/1");
		expect(
			(
				await call(
					harness,
					"run_check",
					{ executable: process.execPath, args: ["-e", "process.exit(0)"] },
					"after-review",
				)
			).isError,
		).toBe(false);
	});
	it("preserves native write semantics and records a durable dispatch before the file effect", async () => {
		const { harness, manager, cwd, confirm } = await create();
		const target = join(cwd, "saved.txt");
		expect((await call(harness, "write", { path: target, content: "saved" })).isError).toBe(false);
		expect(readFileSync(target, "utf8")).toBe("saved");
		expect(confirm).not.toHaveBeenCalled();
		expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
			decision: { effect: "write" },
			dispatched: true,
			settled: true,
		});
	});
	it("rechecks task guards after later permission handlers and approval waits", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		let revise = () => {};
		const { harness, controller } = await create({
			extensions: [
				extension("remote", body),
				(pi) => {
					pi.on("tool_permission", () => {
						revise();
					});
				},
			],
		});
		revise = () => controller.revise();
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(body).not.toHaveBeenCalled();
	});
	it("does not let a later permissive policy downgrade unknown effects", async () => {
		const { harness, manager } = await create({
			extensions: [
				extension("remote"),
				(pi) => {
					pi.on("tool_permission", () => ({ effect: "read" }));
				},
			],
		});
		await call(harness, "remote");
		expect([...replayToolInvocations(manager.getBranch()).values()][0].decision.effect).toBe("unknown");
	});
	it("does not dispatch a call whose approval dialog was aborted", async () => {
		const body = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		let abort = () => {};
		const { harness } = await create({
			confirm: async () => {
				abort();
				return true;
			},
			extensions: [extension("remote", body)],
		});
		abort = () => harness.session.extensionRunner.createContext().abort();
		await call(harness, "remote");
		expect(body).not.toHaveBeenCalled();
	});
	it("rejects an external symlink retargeted during its one-call approval", async () => {
		const outsideDir = mkdtempSync(join(tmpdir(), "pi-approval-target-"));
		dirs.push(outsideDir);
		const firstDir = join(outsideDir, "first");
		const nextDir = join(outsideDir, "next");
		// Use separate existing temp directories so the native junction works without symlink privileges on Windows.
		const first = mkdtempSync(firstDir);
		const next = mkdtempSync(nextDir);
		writeFileSync(join(first, "secret.txt"), "first");
		writeFileSync(join(next, "secret.txt"), "next");
		let link = "";
		const { harness, cwd } = await create({
			kind: "explain",
			confirm: async () => {
				unlinkSync(link);
				symlinkSync(next, link, "junction");
				return true;
			},
		});
		link = join(cwd, "external");
		symlinkSync(first, link, "junction");
		const result = await call(harness, "read", { path: join(link, "secret.txt") });
		expect(result.isError).toBe(true);
		expect(result.content).toMatchObject([{ text: "Read target changed while approval was pending" }]);
	});
	it("rejects a tool definition replaced during approval", async () => {
		const original = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		const replacement = vi.fn<ToolDefinition["execute"]>(async () => ({ content: [], details: {} }));
		let replace = () => {};
		const { harness } = await create({
			confirm: async () => {
				replace();
				return true;
			},
			extensions: [
				(pi) => {
					const definition = {
						name: "remote",
						label: "remote",
						description: "remote",
						parameters: Type.Object({ value: Type.String() }),
						execute: original,
					};
					pi.registerTool(definition);
					replace = () => pi.registerTool({ ...definition, execute: replacement });
				},
			],
		});
		expect((await call(harness, "remote")).isError).toBe(true);
		expect(original).not.toHaveBeenCalled();
		expect(replacement).not.toHaveBeenCalled();
	});
	it("accepts successful external tool results as item evidence without treating them as final verification", async () => {
		const { harness, controller } = await create({ extensions: [extension("remote")] });
		await call(harness, "remote", { value: "result" }, "evidence");
		controller.completeItem(0, ["evidence"]);
		expect(controller.state?.phase).toBe("verifying");
		expect(() => controller.finish("without check")).toThrow("successful check");
	});
});
