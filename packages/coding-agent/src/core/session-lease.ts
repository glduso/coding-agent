/** Kernel-owned writer exclusion, adapted from DeepSeek Harness's JSONL lease/win32 modules (MIT). */
import { createHash } from "node:crypto";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve, toNamespacedPath } from "node:path";
import koffi from "koffi";

// Source: deepseek-harness@841f76d3c51966375ebed9b25512ebce4ac02079,
// packages/session/session-persistence-jsonl/src/{lease,win32}.ts.
// Copyright (c) 2026 DeepSeek. Full MIT notice: docs/licenses/deepseek-harness.txt.
interface WindowsApi {
	create: (security: null, initial: number, maximum: number, name: string) => number;
	wait: (handle: number, milliseconds: number) => number;
	release: (handle: number, count: number, previous: null) => number;
	close: (handle: number) => number;
	error: () => number;
	move: (source: string, target: string, flags: number) => number;
}
let windowsApi: WindowsApi | undefined;
let flock: ((fd: number, operation: number) => number) | undefined;

function windows(): WindowsApi {
	if (windowsApi) return windowsApi;
	const library = koffi.load("kernel32.dll");
	// FFI signatures are the native trust boundary; no JavaScript implementation is accepted here.
	windowsApi = {
		create: library.func("__stdcall", "CreateSemaphoreW", "intptr", [
			"void*",
			"int",
			"int",
			"str16",
		]) as WindowsApi["create"],
		wait: library.func("__stdcall", "WaitForSingleObject", "uint", ["intptr", "uint"]) as WindowsApi["wait"],
		release: library.func("__stdcall", "ReleaseSemaphore", "int", [
			"intptr",
			"int",
			"void*",
		]) as WindowsApi["release"],
		close: library.func("__stdcall", "CloseHandle", "int", ["intptr"]) as WindowsApi["close"],
		error: library.func("__stdcall", "GetLastError", "uint", []) as WindowsApi["error"],
		move: library.func("__stdcall", "MoveFileExW", "int", ["str16", "str16", "uint"]) as WindowsApi["move"],
	};
	return windowsApi;
}

/** Acquire once per writer lifetime, never stealing ownership on a timeout. Closing/death releases it. */
export function acquireSessionLease(file: string): { path: string; release: () => void } {
	const absolute = resolve(file);
	mkdirSync(dirname(absolute), { recursive: true, mode: 0o700 });
	const path = existsSync(absolute)
		? realpathSync(absolute)
		: join(realpathSync(dirname(absolute)), basename(absolute));
	if (existsSync(path) && statSync(path).nlink > 1)
		throw new Error("Hard-linked session files cannot be opened for writing");
	if (process.platform === "win32") {
		const api = windows();
		const name = `Local\\pi-session-lock-${createHash("sha256").update(path.toLowerCase()).digest("hex")}`;
		const handle = api.create(null, 1, 1, name);
		if (handle === 0) throw new Error(`Cannot create session lease: Win32 ${api.error()}`);
		const result = api.wait(handle, 0);
		if (result !== 0) {
			const error = api.error();
			api.close(handle);
			throw new Error(
				result === 258 ? `Session already has a writer: ${path}` : `Session lease failed: Win32 ${error}`,
			);
		}
		let released = false;
		return {
			path,
			release: () => {
				if (released) return;
				released = true;
				const restored = api.release(handle, 1, null);
				const closed = api.close(handle);
				if (!restored || !closed) throw new Error(`Cannot release session lease: Win32 ${api.error()}`);
			},
		};
	}
	flock ??= koffi.load(null).func("int flock(int fd, int operation)") as (fd: number, operation: number) => number;
	const lockPath = `${path}.lock`;
	for (let attempt = 0; attempt < 3; attempt++) {
		const fd = openSync(lockPath, "a", 0o600);
		try {
			if (flock(fd, 2 | 4) !== 0)
				throw new Error(`Session already has a writer, or flock failed (${koffi.errno()}): ${path}`);
			const held = fstatSync(fd);
			const current = statSync(lockPath);
			if (held.ino === current.ino && held.dev === current.dev) {
				let released = false;
				return {
					path,
					release: () => {
						if (!released) {
							released = true;
							closeSync(fd);
						}
					},
				};
			}
		} catch (error) {
			closeSync(fd);
			throw error;
		}
		closeSync(fd);
	}
	throw new Error(`Session lock path changed during acquisition: ${path}`);
}

/** Windows durable rename; same-volume, no copy fallback, replacement only for an owned rewrite. */
export function publishSessionFileWindows(source: string, target: string, replace: boolean): void {
	const api = windows();
	if (!api.move(toNamespacedPath(source), toNamespacedPath(target), 8 | (replace ? 1 : 0)))
		throw new Error(`Cannot publish session: Win32 ${api.error()}: ${target}`);
}
