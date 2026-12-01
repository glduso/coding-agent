/** Buffered durable writer with kernel ownership and retryable drains; adapted from Harness JSONL storage (MIT). */
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import { dirname, join } from "node:path";
import { assertSessionFilePrefix, readSessionFile } from "./session-file.ts";
import { acquireSessionLease, publishSessionFileWindows } from "./session-lease.ts";

// Algorithms adapted from deepseek-harness@841f76d3c51966375ebed9b25512ebce4ac02079,
// packages/session/session-persistence-jsonl/src/{index,storage}.ts.
// Copyright (c) 2026 DeepSeek. Full MIT notice: docs/licenses/deepseek-harness.txt.
export class SessionJournal {
	private readonly lease: ReturnType<typeof acquireSessionLease>;
	private pending: string[] = [];
	private replacement = false;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private failure: unknown;
	private failed = false;
	private needsSync = true;
	private poisoned = false;
	private closed = false;
	private expectedSize: number;

	constructor(file: string, revision: string | null) {
		this.lease = acquireSessionLease(file);
		try {
			const snapshot = readSessionFile(this.lease.path);
			if (snapshot.revision !== revision)
				throw new Error("Session changed since it was read; reopen it before writing");
			assertSessionFilePrefix(snapshot);
			if (snapshot.tail !== "none" && snapshot.entries.length) {
				const fd = fs.openSync(this.lease.path, "r+");
				try {
					if (snapshot.tail === "truncate") fs.ftruncateSync(fd, snapshot.completeBytes);
					else fs.writeSync(fd, "\n", snapshot.bytes, "utf8");
					fs.fsyncSync(fd);
				} finally {
					fs.closeSync(fd);
				}
			}
			this.expectedSize = fs.existsSync(this.lease.path) ? fs.statSync(this.lease.path).size : 0;
		} catch (error) {
			this.lease.release();
			throw error;
		}
	}

	/** Accept an immutable serialized batch into memory; the flush barrier acknowledges durability. */
	append(text: string): void {
		this.assertWritable();
		this.pending.push(text);
		this.schedule();
	}

	/** Queue a complete new file or migration snapshot for atomic publication. */
	replace(text: string): void {
		this.assertWritable();
		if (this.pending.length) throw new Error("Cannot replace a session with pending appends");
		this.replacement = true;
		this.pending.push(text);
		this.schedule();
	}

	/** Retry a failed drain only after rollback succeeded; a failed rollback permanently fences this writer. */
	flush(): void {
		if (this.closed) throw new Error("Session writer is closed");
		if (this.poisoned) throw this.failure;
		if (this.timer) clearTimeout(this.timer);
		this.timer = undefined;
		try {
			if (this.pending.length) {
				const text = this.pending.join("");
				if (this.replacement) this.publish(text);
				else this.write(text);
				this.pending = [];
				this.replacement = false;
			} else if (this.needsSync && fs.existsSync(this.lease.path)) {
				const fd = fs.openSync(this.lease.path, "r+");
				try {
					fs.fsyncSync(fd);
				} finally {
					fs.closeSync(fd);
				}
			}
			this.needsSync = false;
			this.failed = false;
			this.failure = undefined;
		} catch (error) {
			this.failed = true;
			this.failure = error;
			throw error;
		}
	}

	/** Drain accepted events and always release ownership; a failed close reports the storage error. */
	close(): void {
		if (this.closed) return;
		try {
			this.flush();
		} finally {
			this.closed = true;
			if (this.timer) clearTimeout(this.timer);
			this.lease.release();
		}
	}

	private assertWritable(): void {
		if (this.closed) throw new Error("Session writer is closed");
		if (this.failed) throw this.failure;
	}
	private schedule(): void {
		if (this.timer) return;
		this.timer = setTimeout(() => {
			this.timer = undefined;
			try {
				this.flush();
			} catch {
				/* Failure stays latched; no background retry or unhandled exception. */
			}
		}, 200);
		this.timer.unref();
	}
	private write(text: string): void {
		const fd = fs.openSync(this.lease.path, "r+");
		let failed = false;
		let failure: unknown;
		try {
			const size = fs.fstatSync(fd).size;
			if (size !== this.expectedSize) {
				this.poisoned = true;
				throw new Error("Session file changed outside its writer");
			}
			try {
				const bytes = Buffer.from(text);
				let offset = 0;
				while (offset < bytes.length) {
					const written = fs.writeSync(fd, bytes, offset, bytes.length - offset, size + offset);
					if (!written) throw new Error("Session write made no progress");
					offset += written;
				}
				fs.fsyncSync(fd);
				this.expectedSize = size + bytes.length;
			} catch (error) {
				try {
					fs.ftruncateSync(fd, size);
					fs.fsyncSync(fd);
				} catch (rollback) {
					this.poisoned = true;
					throw new AggregateError([error, rollback], "Session write and rollback failed; reopen for recovery");
				}
				throw error;
			}
		} catch (error) {
			failed = true;
			failure = error;
		}
		try {
			fs.closeSync(fd);
		} catch (error) {
			this.poisoned = true;
			throw failed ? new AggregateError([failure, error], "Session operation and close failed") : error;
		}
		if (failed) throw failure;
	}
	private publish(text: string): void {
		const target = this.lease.path;
		const staging = join(dirname(target), `.pi-session-${randomUUID()}.tmp`);
		let published = false;
		try {
			const fd = fs.openSync(staging, "wx", 0o600);
			try {
				fs.writeFileSync(fd, text);
				fs.fsyncSync(fd);
			} finally {
				fs.closeSync(fd);
			}
			const exists = fs.existsSync(target);
			if (exists && fs.statSync(target).size !== this.expectedSize)
				throw new Error("Session changed before publication");
			if (process.platform === "win32") publishSessionFileWindows(staging, target, exists);
			else {
				if (exists) fs.renameSync(staging, target);
				else {
					fs.linkSync(staging, target);
					published = true;
					fs.unlinkSync(staging);
				}
			}
			published = true;
			if (process.platform !== "win32") {
				const directory = fs.openSync(dirname(target), "r");
				try {
					fs.fsyncSync(directory);
				} finally {
					fs.closeSync(directory);
				}
			}
			this.expectedSize = Buffer.byteLength(text);
		} catch (error) {
			// Once publication happened, a failed namespace sync has an uncertain outcome. Never append it twice.
			if (published) this.poisoned = true;
			throw error;
		} finally {
			if (fs.existsSync(staging)) fs.unlinkSync(staging);
		}
	}
}
