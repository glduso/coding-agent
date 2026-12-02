/** Structured verification commands with bounded output, cancellation, and a durable exit status. */
import { spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import type { TaskPlanController } from "../../core/task-plan.ts";
import { OutputAccumulator } from "../../core/tools/output-accumulator.ts";
import { waitForChildProcess } from "../../utils/child-process.ts";
import { killProcessTree, trackDetachedChildPid, untrackDetachedChildPid } from "../../utils/shell.ts";

export interface VerificationResult {
	output: string;
	passed: boolean;
	fullOutputPath?: string;
}

export async function runTaskCheck(
	controller: TaskPlanController,
	cwd: string,
	callId: string,
	executable: string,
	args: string[],
	signal?: AbortSignal,
	checkId?: string,
): Promise<VerificationResult> {
	signal?.throwIfAborted();
	controller.startCheck(callId, executable, args, checkId);
	const result = await runVerificationCommand(cwd, executable, args, signal);
	controller.endCheck(callId, result.passed);
	return result;
}

/** Run an explicit verification with Pi's process waiting and cleanup helpers. */
export async function runVerificationCommand(
	cwd: string,
	executable: string,
	args: string[],
	signal?: AbortSignal,
): Promise<VerificationResult> {
	signal?.throwIfAborted();
	const output = new OutputAccumulator({ maxBytes: 32_000, tempFilePrefix: "pi-task-check" });
	let passed = false;
	let status = "";
	const stdout = new StringDecoder("utf8");
	const stderr = new StringDecoder("utf8");
	const append = (text: string) => {
		output.append(Buffer.from(text, "utf8"));
	};
	try {
		const child = spawn(executable, args, {
			cwd,
			shell: false,
			windowsHide: true,
			detached: process.platform !== "win32",
			stdio: ["ignore", "pipe", "pipe"],
		});
		if (child.pid) trackDetachedChildPid(child.pid);
		let timedOut = false;
		const stop = () => {
			if (child.pid) killProcessTree(child.pid);
		};
		const timer = setTimeout(() => {
			timedOut = true;
			stop();
		}, 120_000);
		child.stdout.on("data", (chunk: Buffer) => append(stdout.write(chunk)));
		child.stderr.on("data", (chunk: Buffer) => append(stderr.write(chunk)));
		try {
			// Match Pi's shell tools: cancellation kills the tree, then waits for exit instead of returning on AbortError.
			if (signal?.aborted) stop();
			else signal?.addEventListener("abort", stop, { once: true });
			const code = await waitForChildProcess(child);
			passed = code === 0 && !timedOut && !signal?.aborted;
			if (timedOut) status = "Verification timed out after 120 seconds";
			else if (signal?.aborted) status = "Verification cancelled";
			else if (code !== 0)
				status =
					code === null ? "Verification terminated without an exit code" : `Verification exited with code ${code}`;
		} finally {
			clearTimeout(timer);
			signal?.removeEventListener("abort", stop);
			if (child.pid) untrackDetachedChildPid(child.pid);
		}
	} catch (error) {
		status = error instanceof Error ? error.message : String(error);
	}
	append(stdout.end());
	append(stderr.end());
	if (status) append(`\n${status}`);
	output.finish();
	await output.closeTempFile();
	const snapshot = output.snapshot();
	let text = snapshot.content;
	if (snapshot.truncation.truncated) {
		const file = snapshot.fullOutputFile;
		const notice =
			file?.kind === "saved"
				? `\n[输出已截断；完整日志：${file.path}]`
				: `\n[输出已截断；完整日志保存失败：${file?.error}]`;
		// Trace previews retain the beginning, so keep the log reference before the bounded tail.
		text = `${notice}\n${text}`;
	}
	return {
		output: text,
		passed,
		...(snapshot.fullOutputFile?.kind === "saved" ? { fullOutputPath: snapshot.fullOutputFile.path } : {}),
	};
}
