import type * as ChildProcessModule from "node:child_process";
import { ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runVerificationCommand } from "../src/extensions/task-runtime/check.ts";
import * as shell from "../src/utils/shell.ts";

vi.mock("node:child_process", async (importOriginal) => {
	const original = await importOriginal<typeof ChildProcessModule>();
	return { ...original, spawn: vi.fn(original.spawn) };
});

describe("task verification command lifecycle", () => {
	const dirs: string[] = [];
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		vi.clearAllMocks();
		for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
	});
	function processFixture() {
		const child = new ChildProcess();
		const stdout = new PassThrough();
		const stderr = new PassThrough();
		child.stdout = stdout;
		child.stderr = stderr;
		Object.defineProperty(child, "pid", { value: 12345 });
		vi.mocked(spawn).mockReturnValueOnce(child);
		const kill = vi.spyOn(shell, "killProcessTree").mockImplementation(() => {});
		return {
			child,
			stdout,
			stderr,
			kill,
			finish: (code: number) => {
				stdout.end();
				stderr.end();
				child.emit("exit", code);
				child.emit("close", code);
			},
		};
	}
	it("does not spawn an already cancelled verification", async () => {
		const abort = new AbortController();
		abort.abort();
		await expect(runVerificationCommand(process.cwd(), "unused", [], abort.signal)).rejects.toThrow();
		expect(spawn).not.toHaveBeenCalled();
	});
	it("kills the process tree on cancellation and does not settle before process exit", async () => {
		const fixture = processFixture();
		const track = vi.spyOn(shell, "trackDetachedChildPid");
		const untrack = vi.spyOn(shell, "untrackDetachedChildPid");
		const abort = new AbortController();
		let settled = false;
		const work = runVerificationCommand(process.cwd(), "test", [], abort.signal).then((result) => {
			settled = true;
			return result;
		});
		fixture.stdout.write("started");
		abort.abort();
		await Promise.resolve();
		expect(settled).toBe(false);
		expect(fixture.kill).toHaveBeenCalledExactlyOnceWith(12345);
		expect(untrack).not.toHaveBeenCalled();
		fixture.finish(0);
		expect(await work).toEqual({ passed: false, output: "started\nVerification cancelled" });
		expect(track).toHaveBeenCalledExactlyOnceWith(12345);
		expect(untrack).toHaveBeenCalledExactlyOnceWith(12345);
	});
	it("waits for exit after timeout and never accepts a zero exit after the deadline", async () => {
		vi.useFakeTimers();
		const fixture = processFixture();
		let settled = false;
		const work = runVerificationCommand(process.cwd(), "test", []).then((result) => {
			settled = true;
			return result;
		});
		await vi.advanceTimersByTimeAsync(120_000);
		expect(fixture.kill).toHaveBeenCalledExactlyOnceWith(12345);
		expect(settled).toBe(false);
		fixture.finish(0);
		expect(await work).toMatchObject({ passed: false, output: expect.stringContaining("timed out") });
		expect(vi.getTimerCount()).toBe(0);
	});
	it("decodes split UTF-8 independently across stdout and stderr", async () => {
		const fixture = processFixture();
		const work = runVerificationCommand(process.cwd(), "test", []);
		const euro = Buffer.from("€");
		const han = Buffer.from("汉");
		fixture.stdout.write(euro.subarray(0, 1));
		fixture.stderr.write(han.subarray(0, 2));
		fixture.stdout.write(euro.subarray(1));
		fixture.stderr.write(han.subarray(2));
		fixture.finish(0);
		expect(await work).toEqual({ passed: true, output: "€汉" });
	});
	it("preserves the complete verbose log and returns a bounded tail with its path", async () => {
		const fixture = processFixture();
		const work = runVerificationCommand(process.cwd(), "test", []);
		fixture.stdout.write("x".repeat(40_000));
		fixture.stderr.write("TAIL");
		fixture.finish(0);
		const result = await work;
		expect(result.passed).toBe(true);
		expect(result.output.length).toBeLessThan(33_000);
		expect(result.output).toContain("TAIL");
		expect(result.output).toContain("输出已截断");
		expect(result.fullOutputPath).toBeDefined();
		expect(result.output.slice(0, 1000)).toContain(result.fullOutputPath!);
		expect(readFileSync(result.fullOutputPath!, "utf8")).toBe(`${"x".repeat(40_000)}TAIL`);
		rmSync(result.fullOutputPath!);
		expect(fixture.kill).not.toHaveBeenCalled();
	});
	it("reports a nonzero exit even when the command produced no output", async () => {
		const fixture = processFixture();
		const work = runVerificationCommand(process.cwd(), "test", []);
		fixture.finish(7);
		expect(await work).toEqual({ passed: false, output: "\nVerification exited with code 7" });
	});
	it("returns a spawn failure as a failed verification", async () => {
		const result = await runVerificationCommand(process.cwd(), "pi-missing-verification-command", []);
		expect(result.passed).toBe(false);
		expect(result.output).toContain("ENOENT");
	});
	it("passes arguments literally without shell interpretation in the requested cwd", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "pi-check-literal-"));
		dirs.push(cwd);
		const literal = "a ; echo injected & $(not-a-command)";
		const result = await runVerificationCommand(cwd, process.execPath, [
			"-e",
			"console.log(process.cwd()); console.log(process.argv[1])",
			literal,
		]);
		expect(result.passed).toBe(true);
		expect(result.output).toContain(cwd);
		expect(result.output).toContain(literal);
	});
	it("cancels a real command and its child before returning", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "pi-check-cancel-"));
		dirs.push(cwd);
		const ready = join(cwd, "ready.json");
		const code =
			"const child=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'inherit'}); child.once('spawn',()=>{require('fs').writeFileSync(process.argv[1],JSON.stringify({parent:process.pid,child:child.pid}));}); setInterval(()=>{},1000);";
		const abort = new AbortController();
		const work = runVerificationCommand(cwd, process.execPath, ["-e", code, ready], abort.signal);
		try {
			await vi.waitFor(() => expect(existsSync(ready)).toBe(true), { timeout: 10_000 });
			const pids = JSON.parse(readFileSync(ready, "utf8")) as { parent: number; child: number };
			abort.abort();
			expect((await work).passed).toBe(false);
			await vi.waitFor(
				() => {
					expect(() => process.kill(pids.parent, 0)).toThrow();
					expect(() => process.kill(pids.child, 0)).toThrow();
				},
				{ timeout: 10_000 },
			);
		} finally {
			abort.abort();
			await work;
		}
	});
});
