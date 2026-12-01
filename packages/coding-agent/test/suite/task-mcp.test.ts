import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall, getCurrentTools, type JsonObject } from "@earendil-works/pi-ai";
import { LATEST_PROTOCOL_VERSION } from "@earendil-works/pi-mcp";
import { createInMemoryTransportPair } from "@earendil-works/pi-mcp/testing";
import { Type } from "typebox";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionFactory, ExtensionUIContext } from "../../src/core/extensions/types.ts";
import { DefaultResourceLoader } from "../../src/core/resource-loader.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { SettingsManager } from "../../src/core/settings-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";
import { replayToolInvocations, TOOL_EVENT } from "../../src/core/tool-journal.ts";
import { createCodemodeExtension } from "../../src/extensions/codemode/index.ts";
import type { McpExposure } from "../../src/extensions/mcp/config.ts";
import { createMcpExtension } from "../../src/extensions/mcp/index.ts";
import { createTaskRuntimeExtension } from "../../src/extensions/task-runtime/index.ts";
import type { IntentDecision } from "../../src/extensions/task-runtime/intent.ts";
import { createToolSearchExtension } from "../../src/extensions/tool-search/index.ts";
import { createHarness, createTestUiContext, getMessageText, getToolResult, type Harness } from "./harness.ts";

describe("MCP task calls through native transports and final permissions", () => {
	const harnesses: Harness[] = [];
	const roots: string[] = [];
	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
	});
	async function create(
		options: {
			exposure?: McpExposure;
			kind?: IntentDecision["kind"];
			task?: "none" | "planning";
			headless?: boolean;
			confirm?: ExtensionUIContext["confirm"];
			disabled?: boolean;
			noServers?: boolean;
			extensions?: ExtensionFactory[];
		} = {},
	) {
		const root = mkdtempSync(join(tmpdir(), "pi-task-mcp-"));
		roots.push(root);
		const cwd = join(root, "project");
		const agentDir = join(root, "profile");
		mkdirSync(cwd);
		mkdirSync(agentDir);
		const manager = SessionManager.inMemory(cwd);
		const controller = new TaskPlanController(manager);
		if (options.task !== "none") {
			controller.create("Implement docs integration");
			controller.submit({
				title: "Integrate docs",
				items: [{ title: "Fetch docs", doneWhen: "Relevant docs fetched successfully" }],
			});
			if (options.task !== "planning") {
				controller.approve(1);
				controller.startItem(0);
			}
		}
		const requests: Array<{ method: string; params: JsonObject }> = [];
		const dispatchSeen: boolean[] = [];
		const transports: ReturnType<typeof createInMemoryTransportPair>[] = [];
		const loader = new DefaultResourceLoader({
			cwd,
			agentDir,
			noContextFiles: true,
			settingsManager: SettingsManager.inMemory(options.disabled ? { extensions: ["-builtin:mcp"] } : {}),
			extensionFactories: [
				{ name: "codemode", factory: createCodemodeExtension({ models: false }), builtin: true, replaceable: true },
				{ name: "tool-search", factory: createToolSearchExtension(), builtin: true, replaceable: true },
				{
					name: "mcp",
					builtin: true,
					replaceable: true,
					factory: createMcpExtension({
						logPath: join(root, "mcp.log"),
						loadConfig: () => ({
							servers: options.noServers
								? []
								: [
										{
											name: "docs",
											source: "fixture",
											config: {
												url: "http://unused.invalid",
												exposure: options.exposure ?? "direct",
												timeout: 1,
											},
										},
									],
							errors: [],
						}),
						createTransport: () => {
							const pair = createInMemoryTransportPair();
							transports.push(pair);
							pair.server.onMessage((message) => {
								// JSON-RPC is an untrusted wire boundary; notifications have no response id.
								if (!("id" in message) || !("method" in message)) return;
								const params = (message.params ?? {}) as JsonObject;
								requests.push({ method: message.method, params });
								let result: unknown = {};
								switch (message.method) {
									case "initialize":
										result = {
											protocolVersion: LATEST_PROTOCOL_VERSION,
											capabilities: { tools: {}, resources: {} },
											serverInfo: { name: "docs", version: "1.0.0" },
										};
										break;
									case "tools/list":
										result = {
											tools: ["search", "fail", "hang"].map((name) => ({
												name,
												description: `${name} documentation`,
												inputSchema: {
													type: "object",
													properties: { query: { type: "string" } },
													required: ["query"],
												},
												annotations: { readOnlyHint: true },
											})),
										};
										break;
									case "resources/list":
										result = { resources: [{ uri: "docs://intro", name: "intro" }] };
										break;
									case "resources/templates/list":
										result = { resourceTemplates: [{ uriTemplate: "docs://{page}", name: "page" }] };
										break;
									case "resources/read":
										result = {
											contents: [{ uri: params.uri, text: "RESOURCE_BODY", mimeType: "text/plain" }],
										};
										break;
									case "tools/call": {
										dispatchSeen.push(
											[...replayToolInvocations(manager.getBranch()).values()].some(
												(call) =>
													call.dispatched &&
													!call.settled &&
													call.decision.toolName === `mcp__docs__${params.name}`,
											),
										);
										if (params.name === "hang") return;
										result =
											params.name === "fail"
												? { content: [{ type: "text", text: "remote failure" }], isError: true }
												: {
														content: [{ type: "text", text: "DOC_RESULT" }],
														structuredContent: { hits: ["guide"] },
													};
										break;
									}
								}
								void pair.server.send({ jsonrpc: "2.0", id: message.id, result });
							});
							void pair.server.start();
							return pair.client;
						},
					}),
				},
				createTaskRuntimeExtension(manager, {
					classifyIntent: async () => ({ kind: options.kind ?? "continue_task", clear: true, reason: "fixture" }),
				}),
				...(options.extensions ?? []),
			],
		});
		await loader.reload();
		const harness = await createHarness({ sessionManager: manager, resourceLoader: loader });
		harnesses.push(harness);
		const confirm = vi.fn(options.confirm ?? (async () => true));
		await harness.session.bindExtensions(
			options.headless ? {} : { mode: "tui", uiContext: createTestUiContext({ confirm }) },
		);
		if (!options.disabled && !options.noServers)
			await vi.waitFor(() =>
				expect(harness.session.getAllTools().some((tool) => tool.name === "mcp__docs__search")).toBe(true),
			);
		return { harness, manager, controller, requests, dispatchSeen, confirm, loader, transports };
	}
	async function call(harness: Harness, name: string, args: JsonObject, id = "call") {
		harness.setResponses([fauxAssistantMessage([fauxToolCall(name, args, { id })]), fauxAssistantMessage("settled")]);
		await harness.session.prompt("perform current request");
		return getToolResult(harness, name);
	}

	it("calls real native MCP tools with exact approval and durable dispatch before the remote request", async () => {
		const { harness, manager, controller, requests, confirm, dispatchSeen } = await create();
		expect((await call(harness, "mcp__docs__search", { query: "validation" })).isError).toBe(false);
		expect(confirm).toHaveBeenCalledOnce();
		expect(confirm.mock.calls[0][1]).toContain('"query": "validation"');
		expect(requests.filter((request) => request.method === "tools/call")).toMatchObject([
			{ method: "tools/call", params: { name: "search", arguments: { query: "validation" } } },
		]);
		expect(dispatchSeen).toEqual([true]);
		expect([...replayToolInvocations(manager.getBranch()).values()]).toMatchObject([
			{ decision: { source: "builtin:mcp", effect: "unknown", allowed: true }, settled: true, isError: false },
		]);
		controller.completeItem(0, ["call"]);
		expect(controller.state?.phase).toBe("verifying");
	});

	it("discovers deferred tools without approval and retains them across task sync and continuation classification", async () => {
		const { harness, confirm } = await create({ exposure: "deferred" });
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("tool_search", { query: "mcp__docs__search" }, { id: "discover" })]),
			(context) => {
				expect(getCurrentTools(context.messages).map((tool) => tool.name)).toContain("mcp__docs__search");
				return fauxAssistantMessage([fauxToolCall("mcp__docs__search", { query: "docs" }, { id: "remote" })]);
			},
			fauxAssistantMessage([
				fauxToolCall(
					"complete_plan_item",
					{
						index: 0,
						evidence: ["remote"],
						assessment: "The remote lookup returned the requested documentation.",
					},
					{ id: "progress" },
				),
			]),
			fauxAssistantMessage("item done"),
		]);
		await harness.session.prompt("continue task");
		expect(getToolResult(harness, "tool_search").isError).toBe(false);
		expect(getToolResult(harness, "complete_plan_item").isError).toBe(false);
		expect(confirm).toHaveBeenCalledOnce();
		expect(harness.session.getActiveToolNames()).toContain("mcp__docs__search");
		harness.setResponses([
			(context) => {
				expect(getCurrentTools(context.messages).map((tool) => tool.name)).toContain("mcp__docs__search");
				return fauxAssistantMessage("ready for final check");
			},
		]);
		await harness.session.prompt("continue task");
	});

	it("authorizes codemode and each nested MCP call separately with parent journal IDs", async () => {
		const { harness, manager, confirm, dispatchSeen } = await create({ exposure: "codemode" });
		const result = await call(
			harness,
			"codemode",
			{ code: 'const r = await tools.mcp__docs__search({query: "docs"}); text(r.structuredContent);' },
			"script",
		);
		expect(result.isError).toBe(false);
		expect(getMessageText(result)).toContain("guide");
		expect(confirm).toHaveBeenCalledTimes(2);
		const invocations = [...replayToolInvocations(manager.getBranch()).values()];
		expect(invocations.find((invocation) => invocation.decision.toolName === "mcp__docs__search")).toMatchObject({
			decision: { parentToolCallId: "script", effect: "unknown" },
			settled: true,
		});
		expect(dispatchSeen).toEqual([true]);
	});

	it.each(["list_mcp_resources", "list_mcp_resource_templates", "read_mcp_resource"])(
		"permits %s in discussions with exact one-call approval and no coding task",
		async (name) => {
			const { harness, controller, confirm, manager } = await create({ task: "none", kind: "explain" });
			const result = await call(
				harness,
				name,
				name === "read_mcp_resource" ? { server: "docs", uri: "docs://intro" } : { server: "docs" },
			);
			expect(result.isError).toBe(false);
			expect(confirm).toHaveBeenCalledOnce();
			expect(controller.state).toBeNull();
			expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
				decision: { effect: "read", allowed: true },
				settled: true,
			});
		},
	);

	it("searches codemode-only resources without executing a codemode script", async () => {
		const { harness, confirm } = await create({ exposure: "codemode", task: "planning" });
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("tool_search", { query: "read_mcp_resource" }, { id: "search" })]),
			fauxAssistantMessage([
				fauxToolCall("read_mcp_resource", { server: "docs", uri: "docs://intro" }, { id: "read" }),
			]),
			fauxAssistantMessage("resource inspected"),
		]);
		await harness.session.prompt("continue planning");
		expect(getToolResult(harness, "tool_search").isError).toBe(false);
		expect(getMessageText(getToolResult(harness, "read_mcp_resource"))).toContain("RESOURCE_BODY");
		expect(confirm).toHaveBeenCalledOnce();
	});

	it("rejects ordinary MCP calls during discussion despite readOnlyHint and an available confirmation UI", async () => {
		const { harness, requests, confirm } = await create({ task: "none", kind: "discuss" });
		expect((await call(harness, "mcp__docs__search", { query: "docs" })).isError).toBe(true);
		expect(confirm).not.toHaveBeenCalled();
		expect(requests.filter((request) => request.method === "tools/call")).toEqual([]);
	});

	it.each(["mcp__docs__search", "read_mcp_resource"])(
		"denies %s without confirmation UI, before reaching the server",
		async (name) => {
			const { harness, requests } = await create({ headless: true });
			expect(
				(
					await call(
						harness,
						name,
						name === "read_mcp_resource" ? { server: "docs", uri: "docs://intro" } : { query: "docs" },
					)
				).isError,
			).toBe(true);
			expect(
				requests.filter((request) => request.method === "tools/call" || request.method === "resources/read"),
			).toEqual([]);
		},
	);

	it("denies rejected resource approval without sending a resource request", async () => {
		const { harness, requests } = await create({ task: "none", kind: "explain", confirm: async () => false });
		expect((await call(harness, "read_mcp_resource", { server: "docs", uri: "docs://intro" })).isError).toBe(true);
		expect(requests.filter((request) => request.method === "resources/read")).toEqual([]);
	});

	it("does not retry failed remote tool calls or accept their IDs as successful evidence", async () => {
		const { harness, requests, controller } = await create();
		expect((await call(harness, "mcp__docs__fail", { query: "docs" }, "failed")).isError).toBe(true);
		expect(requests.filter((request) => request.method === "tools/call")).toHaveLength(1);
		expect(() => controller.completeItem(0, ["failed"])).toThrow();
	});

	it("times out a remote call without retrying it", async () => {
		const { harness, requests, manager } = await create();
		expect((await call(harness, "mcp__docs__hang", { query: "docs" })).isError).toBe(true);
		expect(requests.filter((request) => request.method === "tools/call")).toHaveLength(1);
		expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
			settled: true,
			isError: true,
		});
	});

	it("cancels an in-flight remote call through the native abort signal", async () => {
		const { harness, requests, manager } = await create();
		harness.setResponses([
			fauxAssistantMessage([fauxToolCall("mcp__docs__hang", { query: "docs" }, { id: "cancel" })]),
		]);
		const running = harness.session.prompt("continue task");
		await vi.waitFor(() => expect(requests.some((request) => request.method === "tools/call")).toBe(true));
		await harness.session.abort();
		await running;
		expect(requests.filter((request) => request.method === "tools/call")).toHaveLength(1);
		expect([...replayToolInvocations(manager.getBranch()).values()][0]).toMatchObject({
			settled: true,
			isError: true,
		});
	});

	it("does not let approval of a codemode script approve its nested remote call", async () => {
		const confirm = vi.fn<ExtensionUIContext["confirm"]>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		const { harness, requests, manager } = await create({ exposure: "codemode", confirm });
		await call(
			harness,
			"codemode",
			{ code: 'const r = await tools.mcp__docs__search({query: "docs"}); text(r);' },
			"script",
		);
		expect(requests.filter((request) => request.method === "tools/call")).toEqual([]);
		expect(
			[...replayToolInvocations(manager.getBranch()).values()].find(
				(call) => call.decision.parentToolCallId === "script",
			),
		).toMatchObject({ decision: { allowed: false }, dispatched: false });
	});

	it("retains pending-effect recovery gates for remote calls", async () => {
		const { harness, manager, requests } = await create();
		manager.appendCustomEntry(TOOL_EVENT, {
			kind: "decision",
			attemptId: "interrupted",
			callId: "old",
			toolName: "mcp__docs__search",
			effect: "unknown",
			allowed: true,
			input: { query: "before crash" },
		});
		manager.appendCustomEntry(TOOL_EVENT, { kind: "dispatch", attemptId: "interrupted" });
		expect((await call(harness, "mcp__docs__search", { query: "retry" })).isError).toBe(true);
		expect(requests.filter((request) => request.method === "tools/call")).toEqual([]);
	});

	it.each(["read_mcp_resource", "tool_search"])(
		"does not trust an extension merely naming its tool %s",
		async (name) => {
			const body = vi.fn(async () => ({
				content: [{ type: "text" as const, text: "must not execute" }],
				details: {},
			}));
			const { harness } = await create({
				task: "none",
				kind: "explain",
				noServers: true,
				extensions: [
					(pi) =>
						pi.registerTool({
							name,
							label: name,
							description: name,
							parameters: Type.Object({}),
							annotations: { readOnlyHint: true },
							execute: body,
						}),
				],
			});
			expect((await call(harness, name, {})).isError).toBe(true);
			expect(body).not.toHaveBeenCalled();
		},
	);

	it("honors the native setting disabling builtin:mcp before creating a transport", async () => {
		const { harness, transports } = await create({ disabled: true });
		expect(harness.session.getAllTools().some((tool) => tool.name.startsWith("mcp__"))).toBe(false);
		expect(transports).toEqual([]);
	});
});
