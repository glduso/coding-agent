/** Record expected file hashes inside Pi's native mutation queue and reconcile uncertain effects without replay. */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, open, readFile } from "node:fs/promises";
import type { TaskPlanController } from "./task-plan.ts";
import { assertTaskWorkspacePath } from "./task-workspace.ts";
import { createEditToolDefinition } from "./tools/edit.ts";
import { createWriteToolDefinition } from "./tools/write.ts";

/** Hash bytes rather than normalized text, including BOMs and line endings. */
export async function fileHash(path: string): Promise<string | null> {
	try {
		return createHash("sha256")
			.update(await readFile(path))
			.digest("hex");
	} catch (error) {
		// Filesystem errors are an external trust boundary; only absence is a valid empty baseline.
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
		throw error;
	}
}

/** Provides wrapped native write/edit tools, with a call-local durable intent for each actual write. */
export class TaskFiles {
	private readonly controller: TaskPlanController;
	private readonly cwd: string;
	private readonly scope = new AsyncLocalStorage<{
		callId: string;
		taskId: string;
		revision: number;
		baseline?: { path: string; hash: string };
	}>();
	constructor(controller: TaskPlanController, cwd: string) {
		this.controller = controller;
		this.cwd = cwd;
	}

	tools() {
		const write = createWriteToolDefinition(this.cwd, {
			operations: {
				mkdir: async (path) => {
					await this.guard(path);
					await mkdir(path, { recursive: true });
				},
				writeFile: (path, content) => this.write(path, content),
			},
		});
		const edit = createEditToolDefinition(this.cwd, {
			operations: {
				access: async (path) => {
					await this.guard(path);
					await access(path);
				},
				readFile: async (path) => {
					await this.guard(path);
					const bytes = await readFile(path);
					const scope = this.scope.getStore();
					if (scope) scope.baseline = { path, hash: createHash("sha256").update(bytes).digest("hex") };
					return bytes;
				},
				writeFile: (path, content) => this.write(path, content),
			},
		});
		return {
			write: {
				...write,
				executionMode: "sequential" as const,
				execute: async (...args: Parameters<typeof write.execute>) => {
					const state = this.controller.assertExecutable();
					if (!state.items.some((item) => item.status === "running"))
						throw new Error("Start a plan item before modifying files");
					return this.scope.run({ callId: args[0], taskId: state.id, revision: state.revision }, () =>
						write.execute(...args),
					);
				},
			},
			edit: {
				...edit,
				executionMode: "sequential" as const,
				execute: async (...args: Parameters<typeof edit.execute>) => {
					const state = this.controller.assertExecutable();
					if (!state.items.some((item) => item.status === "running"))
						throw new Error("Start a plan item before modifying files");
					return this.scope.run({ callId: args[0], taskId: state.id, revision: state.revision }, () =>
						edit.execute(...args),
					);
				},
			},
		};
	}

	/** Inspect only the latest operation for each path. Never rerun an edit or overwrite a conflict. */
	async reconcile(): Promise<void> {
		const state = this.controller.state;
		if (!state || state.phase === "completed" || state.phase === "cancelled") return;
		const latest = new Map(state.files.map((file) => [file.path, file]));
		for (const file of latest.values()) {
			await this.guard(file.path);
			const observed = await fileHash(file.path);
			const outcome = !file.outcome
				? observed === file.expected
					? "applied"
					: observed === file.before
						? "not_applied"
						: "conflict"
				: observed === file.observed
					? file.outcome
					: "conflict";
			if (file.outcome !== outcome || observed !== file.observed)
				this.controller.resolveFile(file.id, outcome, observed);
		}
	}

	/** Human review accepts current bytes as a new baseline; it does not claim the old operation succeeded. */
	async review(id: string): Promise<void> {
		const file = this.controller.state?.files.find((file) => file.id === id);
		if (!file) throw new Error("Unknown file operation");
		await this.guard(file.path);
		this.controller.resolveFile(id, "reviewed", await fileHash(file.path));
	}

	private async write(path: string, content: string): Promise<void> {
		const state = this.controller.assertExecutable();
		const scope = this.scope.getStore();
		if (
			!scope ||
			scope.taskId !== state.id ||
			scope.revision !== state.revision ||
			!state.items.some((item) => item.status === "running")
		)
			throw new Error("Start a plan item before modifying files");
		await this.guard(path);
		// Edits are computed from the bytes read by Pi. Do not replace this baseline with a later read.
		const before = scope.baseline?.path === path ? scope.baseline.hash : await fileHash(path);
		const expected = createHash("sha256").update(content, "utf8").digest("hex");
		const id = randomUUID();
		this.controller.fileIntent({ id, callId: scope.callId, path, before, expected });
		// Detect a change between reading the baseline and dispatching this write.
		if ((await fileHash(path)) !== before) {
			this.controller.resolveFile(id, "conflict", await fileHash(path));
			throw new Error("File changed before write; inspect it before retrying");
		}
		try {
			const handle = await open(path, "w");
			try {
				await handle.writeFile(content, "utf8");
				await handle.sync();
			} finally {
				await handle.close();
			}
			const observed = await fileHash(path);
			this.controller.resolveFile(id, observed === expected ? "applied" : "conflict", observed);
			if (observed !== expected) throw new Error("File changed during write; inspect the conflict");
		} catch (error) {
			await this.reconcile();
			throw error;
		}
	}

	private async guard(path: string): Promise<void> {
		await assertTaskWorkspacePath(this.cwd, path);
	}
}
