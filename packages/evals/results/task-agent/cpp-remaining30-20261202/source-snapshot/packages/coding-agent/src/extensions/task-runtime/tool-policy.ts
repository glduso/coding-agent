/** Task intent, workspace access and exact-call approvals over Pi's final dispatch seam. */
import { realpath } from "node:fs/promises";
import { basename, dirname } from "node:path";
import type { ExtensionContext, ToolPermissionEvent, ToolPermissionEventResult } from "../../core/extensions/types.ts";
import {
	LIST_MCP_RESOURCE_TEMPLATES_TOOL,
	LIST_MCP_RESOURCES_TOOL,
	READ_MCP_RESOURCE_TOOL,
} from "../../core/mcp-servers.ts";
import type { TaskFiles } from "../../core/task-files.ts";
import type { TaskPlanController } from "../../core/task-plan.ts";
import { assertTaskWorkspacePath } from "../../core/task-workspace.ts";
import { assertToolEffectsReviewed, type ToolEffect } from "../../core/tool-journal.ts";
import { resolveReadPathAsync } from "../../core/tools/path-utils.ts";
import { isPathWithin, pathsEqual } from "../../utils/paths.ts";
import { type IntentDecision, isTaskIntent } from "./intent.ts";

export const TASK_READ_TOOLS = ["read", "grep", "find", "ls"];
export const TASK_MCP_RESOURCE_TOOLS = [
	LIST_MCP_RESOURCES_TOOL,
	LIST_MCP_RESOURCE_TEMPLATES_TOOL,
	READ_MCP_RESOURCE_TOOL,
];

/** Trusted local definitions get narrow capabilities; all other definitions require explicit per-call approval. */
export class TaskToolPolicy {
	private readonly trusted = new WeakMap<object, ToolEffect>();
	private readonly memoryWrites = new WeakSet<object>();
	private readonly controller: TaskPlanController;
	private readonly files: TaskFiles;
	private readonly getIntent: () => IntentDecision;
	private readonly getSkillFiles: () => string[];
	constructor(
		controller: TaskPlanController,
		files: TaskFiles,
		getIntent: () => IntentDecision,
		getSkillFiles: () => string[],
	) {
		this.controller = controller;
		this.files = files;
		this.getIntent = getIntent;
		this.getSkillFiles = getSkillFiles;
	}

	trust(definition: object, effect: ToolEffect): void {
		this.trusted.set(definition, effect);
	}

	/** Memory mutations require explicit confirmation, independently of a code-change plan. */
	trustMemoryWrite(definition: object): void {
		this.trust(definition, "write");
		this.memoryWrites.add(definition);
	}

	async authorize(event: ToolPermissionEvent, ctx: ExtensionContext): Promise<ToolPermissionEventResult> {
		const intent = this.getIntent();
		// These are host-owned protocol adapters, not tools self-reporting readOnlyHint or matching a name.
		const resource = event.sourceInfo.path === "builtin:mcp" && TASK_MCP_RESOURCE_TOOLS.includes(event.toolName);
		const discovery = event.sourceInfo.path === "builtin:tool-search" && event.toolName === "tool_search";
		const memoryWrite = this.memoryWrites.has(event.definition);
		const effect =
			(resource || discovery ? "read" : this.trusted.get(event.definition)) ??
			(event.sourceInfo.source === "builtin" && TASK_READ_TOOLS.includes(event.toolName) ? "read" : "unknown");
		try {
			event.signal?.throwIfAborted();
			const state = this.controller.state;
			let needsApproval = memoryWrite || resource || effect === "execute" || effect === "unknown";
			let path: string | undefined;
			let canonicalPath: string | undefined;
			let skillFile: string | undefined;
			if (effect === "read" && !this.trusted.has(event.definition) && !resource && !discovery) {
				// Final input has already crossed Pi's schema validator; overrides never inherit builtin read privileges.
				path = await resolveReadPathAsync((event.input.path as string | undefined) || ".", ctx.cwd);
				try {
					await assertTaskWorkspacePath(this.controller.manager.getCwd(), path);
				} catch (error) {
					if (!(error instanceof Error) || !error.message.includes("outside the task workspace")) throw error;
					skillFile = await this.skillForRead(path);
					needsApproval = skillFile === undefined;
				}
				canonicalPath = await realpath(path);
			} else if (effect !== "read") {
				if (memoryWrite) this.assertEffectsReviewed(event.ancestors);
				else await this.assertAuthorized(event, intent, effect);
			}
			if (needsApproval) {
				if (!ctx.hasUI) throw new Error("Tool requires one-call approval, but no approval UI is available");
				const approved = await ctx.ui.confirm(
					`Allow ${event.toolName} once?`,
					`Call: ${event.toolCallId}\nSource: ${event.sourceInfo.path}\nWorkspace: ${this.controller.manager.getCwd()}\n${canonicalPath ? `Resolved path: ${canonicalPath}\n` : ""}Arguments:\n${JSON.stringify(event.input, null, 2)}`,
					{ signal: event.signal, blockedKind: "permission" },
				);
				if (!approved) throw new Error("User denied or dismissed tool approval");
				event.signal?.throwIfAborted();
			}
			return {
				effect,
				guard: async () => {
					event.signal?.throwIfAborted();
					const current = this.controller.state;
					if (
						this.getIntent() !== intent ||
						state?.id !== current?.id ||
						state?.revision !== current?.revision ||
						state?.phase !== current?.phase ||
						state?.itemStart !== current?.itemStart
					)
						throw new Error("Request or task changed while tool approval was pending");
					if (memoryWrite) this.assertEffectsReviewed(event.ancestors);
					else if (effect !== "read") await this.assertAuthorized(event, intent, effect);
					if (path && (await realpath(path)) !== canonicalPath)
						throw new Error("Read target changed while approval was pending");
					if (path && skillFile && (await this.skillForRead(path)) !== skillFile)
						throw new Error("Skill read access changed before dispatch");
				},
			};
		} catch (error) {
			return { block: true, effect, reason: error instanceof Error ? error.message : String(error) };
		}
	}

	private async skillForRead(path: string): Promise<string | undefined> {
		for (const file of this.getSkillFiles()) {
			// Flat Markdown entries have no dedicated bundle directory: grant only the entry file.
			try {
				if (pathsEqual(file, path)) {
					await realpath(file);
					return file;
				}
				if (basename(file) !== "SKILL.md") continue;
				const root = dirname(file);
				if (!isPathWithin(root, path)) continue;
				await assertTaskWorkspacePath(root, path);
				// A registered symlinked SKILL.md must not grant its unrelated lexical parent.
				if (!isPathWithin(await realpath(root), await realpath(file))) continue;
				return file;
			} catch {
				// Missing entries and escaping symlinks retain the ordinary external-read approval path.
			}
		}
		return undefined;
	}

	private async assertAuthorized(
		event: ToolPermissionEvent,
		intent: IntentDecision,
		effect: ToolEffect,
	): Promise<void> {
		const state = this.controller.state;
		if (effect === "execute" && event.toolName === "run_check" && intent.kind === "verify") {
			this.assertEffectsReviewed(event.ancestors);
			return;
		}
		if (!isTaskIntent(intent))
			throw new Error(`Current intent is ${intent.kind}; tool effects and plan transitions are not authorized`);
		if (effect === "control" && event.toolName === "submit_plan" && state?.phase === "planning") return;
		await this.files.reconcile();
		const executable = this.controller.assertExecutable();
		this.assertEffectsReviewed(event.ancestors);
		if (
			effect !== "control" &&
			executable.phase === "executing" &&
			!executable.items.some((item) => item.status === "running")
		)
			throw new Error("Start a plan item before executing tools with side effects");
	}

	private assertEffectsReviewed(ancestors: readonly string[]): void {
		const state = this.controller.state;
		assertToolEffectsReviewed(this.controller.manager, [
			...ancestors,
			...(state?.reviewedCalls ?? []),
			...(state?.files.filter((file) => file.outcome && file.outcome !== "conflict").map((file) => file.callId) ??
				[]),
		]);
	}
}
