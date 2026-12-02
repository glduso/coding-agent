/** Assemble the actual Task Agent SDK and scripted UI; do not approve by mutating plan state. */
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import {
	createAgentSessionFromServices,
	createAgentSessionServices,
	type ExtensionFactory,
	type ExtensionUIContext,
	type InlineExtension,
	ModelRuntime,
	type SessionManager,
	SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { TaskPlanController } from "../../../coding-agent/src/core/task-plan.ts";
import { createTaskRuntimeExtension } from "../../../coding-agent/src/extensions/task-runtime/index.ts";
import { theme } from "../../../coding-agent/src/modes/interactive/theme/theme.ts";
import { EvaluationBudget } from "./budget.ts";

export interface RuntimeOptions {
	root: string;
	manager: SessionManager;
	modelId: string;
	extensions?: InlineExtension[];
	onWriteResult?: () => Promise<void>;
	baseUrl?: string;
	skillDirectory?: string;
	approveTool?: (title: string, input: unknown) => boolean;
	maxTools?: number;
	initialToolCalls?: number;
}

/** Adapted from Pi's existing test UI; production permission and approval handlers still run. */
function scriptedUi(root: string, approveTool?: RuntimeOptions["approveTool"]): ExtensionUIContext {
	return {
		select: async (title, options) => {
			const choice = options.includes("Approve this plan") ? "Approve this plan" : undefined;
			appendFileSync(join(root, "approvals.jsonl"), `${JSON.stringify({ kind: "plan", title, choice })}\n`);
			return choice;
		},
		confirm: async (title, message) => {
			let allowed = false;
			try {
				const args: unknown = JSON.parse(message.slice(message.indexOf("Arguments:\n") + 11));
				if (approveTool) allowed = approveTool(title, args);
				// UI data is a string/wire boundary. Only this public check and the fixture MCP tool are approved.
				else if (
					title === "Allow run_check once?" &&
					args &&
					typeof args === "object" &&
					"executable" in args &&
					"args" in args
				)
					allowed =
						args.executable === process.execPath &&
						Array.isArray(args.args) &&
						args.args.length === 1 &&
						args.args[0] === "public-tests.mjs";
				else if (title === "Allow mcp__fixture__lookup once?") allowed = true;
				else if (
					title === "Allow read_mcp_resource once?" ||
					title === "Allow list_mcp_resources once?" ||
					title === "Allow list_mcp_resource_templates once?"
				)
					allowed = true;
			} catch (error) {
				// Scripted validators must surface their reason instead of impersonating a user's denial.
				if (approveTool) throw error;
				/* Malformed approval text is never a grant. */
			}
			appendFileSync(
				join(root, "approvals.jsonl"),
				`${JSON.stringify({ kind: "tool", title, message, allowed })}\n`,
			);
			return allowed;
		},
		input: async () => undefined,
		notify: () => {},
		onTerminalInput: () => () => {},
		setStatus: () => {},
		setWorkingMessage: () => {},
		setWorkingVisible: () => {},
		setWorkingIndicator: () => {},
		setHiddenThinkingLabel: () => {},
		setWidget: () => {},
		setFooter: () => {},
		setHeader: () => {},
		setTitle: () => {},
		custom: async <T>() => undefined as T,
		pasteToEditor: () => {},
		setEditorText: () => {},
		getEditorText: () => "",
		editor: async () => undefined,
		addAutocompleteProvider: () => {},
		setEditorComponent: () => {},
		getEditorComponent: () => undefined,
		theme,
		getAllThemes: () => [],
		getTheme: () => undefined,
		setTheme: () => ({ success: false, error: "Not used in evaluation" }),
		getToolsExpanded: () => false,
		setToolsExpanded: () => {},
	};
}

/** Credentials stay in memory; generated command subprocesses do not inherit the key. */
export async function createTaskEvalRuntime(options: RuntimeOptions) {
	const key = process.env.DEEPSEEK_API_KEY;
	if (!key) throw new Error("DEEPSEEK_API_KEY is required");
	const modelRuntime = await ModelRuntime.create({
		credentials: new InMemoryCredentialStore(),
		modelsPath: null,
		allowModelNetwork: false,
	});
	await modelRuntime.setRuntimeApiKey("deepseek", key);
	delete process.env.DEEPSEEK_API_KEY;
	if (options.baseUrl) {
		modelRuntime.registerProvider("deepseek", { baseUrl: options.baseUrl });
		await modelRuntime.refresh({ allowNetwork: false });
	}
	const streamSimple = modelRuntime.streamSimple.bind(modelRuntime);
	modelRuntime.streamSimple = (model, context, settings) => {
		const stream = streamSimple(model, context, settings);
		void stream
			.result()
			.then((message) =>
				appendFileSync(
					join(options.root, "usage.jsonl"),
					`${JSON.stringify({ model: model.id, usage: message.usage, stopReason: message.stopReason })}\n`,
				),
			);
		return stream;
	};
	const budget = new EvaluationBudget(options.maxTools ?? 100, options.initialToolCalls ?? 0);
	const observer: ExtensionFactory = (pi) => {
		pi.on("tool_call", (_event, ctx) => {
			if (!budget.take()) {
				ctx.abort();
				return { block: true, reason: "Evaluation tool-call budget exhausted" };
			}
		});
		pi.on("context", (event) => ({
			messages: [
				...event.messages,
				{
					role: "custom",
					customType: "evaluation-budget",
					content: budget.message,
					display: false,
					timestamp: Date.now(),
				},
			],
		}));
		pi.on("tool_result", async (event, ctx) => {
			if (!event.isError && ["write", "edit"].includes(event.toolName)) await options.onWriteResult?.();
			if (budget.exhausted) ctx.abort();
		});
	};
	const services = await createAgentSessionServices({
		cwd: options.manager.getCwd(),
		agentDir: join(options.root, "profile"),
		modelRuntime,
		settingsManager: SettingsManager.inMemory({ retry: { enabled: false }, compaction: { enabled: false } }),
		resourceLoaderOptions: {
			noExtensions: true,
			additionalExtensionPaths: (options.extensions ?? []).flatMap((entry) =>
				typeof entry !== "function" && entry.builtin ? [`builtin:${entry.name}`] : [],
			),
			noSkills: true,
			additionalSkillPaths: options.skillDirectory ? [options.skillDirectory] : [],
			noPromptTemplates: true,
			noContextFiles: true,
			extensionFactories: [
				createTaskRuntimeExtension(options.manager, { memoryDir: join(options.root, "memory") }),
				...(options.extensions ?? []),
				observer,
			],
		},
	});
	const selected = modelRuntime.getModel("deepseek", options.modelId);
	if (!selected) throw new Error(`Unavailable DeepSeek model: ${options.modelId}`);
	const { session } = await createAgentSessionFromServices({
		services,
		sessionManager: options.manager,
		model: { ...selected, maxTokens: 8192 },
		thinkingLevel: "off",
	});
	await session.bindExtensions({ mode: "tui", uiContext: scriptedUi(options.root, options.approveTool) });
	if (options.extensions?.some((entry) => typeof entry !== "function" && entry.name === "mcp")) {
		const until = Date.now() + 10000;
		while (!session.getAllTools().some((tool) => tool.name === "mcp__fixture__lookup") && Date.now() < until)
			await new Promise((done) => setTimeout(done, 50));
		if (!session.getAllTools().some((tool) => tool.name === "mcp__fixture__lookup"))
			throw new Error("Evaluation MCP fixture failed to load before the first model request");
	}
	return {
		session,
		services,
		controller: new TaskPlanController(options.manager),
		stopReason: () => {
			if (budget.exhausted) return "tool_budget_exhausted";
			return options.manager
				.getBranch()
				.some(
					(entry) =>
						entry.type === "custom" &&
						entry.customType === "harness.progress.v1" &&
						entry.data &&
						typeof entry.data === "object" &&
						"kind" in entry.data &&
						entry.data.kind === "stopped",
				)
				? "repeated_reads"
				: null;
		},
	};
}
