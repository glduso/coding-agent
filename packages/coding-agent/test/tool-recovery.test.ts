import { fork } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { SessionManager } from "../src/core/session-manager.ts";
import { assertToolEffectsReviewed, replayToolInvocations, reviewToolInvocation } from "../src/core/tool-journal.ts";
import { createTaskRuntimeExtension } from "../src/extensions/task-runtime/index.ts";

describe("nested dispatch crash recovery", () => {
	it("keeps both pending effects after a real process kill without replaying either tool", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "pi-nested-crash-"));
		const child = fork(fileURLToPath(new URL("./fixtures/nested-tool-crash.ts", import.meta.url)), [cwd], {
			execArgv: ["--import", new URL("../src/experimental/source-resolver.ts", import.meta.url).href],
			silent: true,
		});
		let errors = "";
		child.stderr?.on("data", (chunk) => {
			errors += String(chunk);
		});
		let manager: SessionManager | undefined;
		try {
			const file = await new Promise<string>((resolve, reject) => {
				child.once("message", (message: { file: string }) => resolve(message.file));
				child.once("error", reject);
				child.once("exit", () => reject(new Error(errors || "Child exited before the external effect")));
			});
			const exit = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			child.kill("SIGKILL");
			await exit;
			manager = SessionManager.open(file);
			const before = readFileSync(join(cwd, "effect.txt"), "utf8");
			// Assembling the task host validates this journal without executing any recorded invocation.
			expect(() => createTaskRuntimeExtension(manager!)).not.toThrow();
			const invocations = [...replayToolInvocations(manager.getBranch()).values()];
			expect(invocations).toHaveLength(2);
			expect(invocations.every((call) => call.dispatched && !call.settled)).toBe(true);
			const dispatch = vi.fn();
			const continueExecution = () => {
				assertToolEffectsReviewed(manager!);
				dispatch();
			};
			expect(continueExecution).toThrow("resolve-call root");
			expect(reviewToolInvocation(manager, "root")).toBe(true);
			expect(continueExecution).toThrow("resolve-call root/1");
			expect(dispatch).not.toHaveBeenCalled();
			expect(reviewToolInvocation(manager, "root/1")).toBe(true);
			expect(continueExecution).not.toThrow();
			expect(dispatch).toHaveBeenCalledOnce();
			expect(readFileSync(join(cwd, "effect.txt"), "utf8")).toBe(before);
		} finally {
			manager?.close();
			if (child.exitCode === null && child.signalCode === null) {
				const exit = new Promise<void>((resolve) => child.once("exit", () => resolve()));
				child.kill("SIGKILL");
				await exit;
			}
			rmSync(cwd, { recursive: true, force: true });
		}
	});
});
