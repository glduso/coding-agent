import { fork } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionExecution } from "../src/core/session-execution.ts";
import { loadEntriesFromFile, SessionManager } from "../src/core/session-manager.ts";

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof fs>();
	return {
		...actual,
		writeSync: vi.fn(actual.writeSync),
		fsyncSync: vi.fn(actual.fsyncSync),
		ftruncateSync: vi.fn(actual.ftruncateSync),
		closeSync: vi.fn(actual.closeSync),
	};
});
const actual = await vi.importActual<typeof fs>("node:fs");

describe("session persistence foundation", () => {
	const dirs: string[] = [];
	const managers: SessionManager[] = [];
	beforeEach(() => {
		vi.mocked(fs.writeSync).mockImplementation(actual.writeSync);
		vi.mocked(fs.fsyncSync).mockImplementation(actual.fsyncSync);
		vi.mocked(fs.ftruncateSync).mockImplementation(actual.ftruncateSync);
		vi.mocked(fs.closeSync).mockImplementation(actual.closeSync);
		vi.clearAllMocks();
	});
	afterEach(() => {
		vi.useRealTimers();
		for (const manager of managers.splice(0)) {
			try {
				manager.close();
			} catch {
				/* Failure tests assert the original error and lease release. */
			}
		}
		for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
	});
	function create() {
		const dir = fs.mkdtempSync(join(tmpdir(), "pi-persistence-"));
		dirs.push(dir);
		const manager = SessionManager.create(dir, dir);
		managers.push(manager);
		manager.appendMessage({ role: "user", content: "hello", timestamp: 1 });
		manager.flush();
		return { manager, dir, file: manager.getSessionFile()! };
	}
	function open(file: string) {
		const manager = SessionManager.open(file);
		managers.push(manager);
		return manager;
	}
	const append = (manager: SessionManager, text: string) =>
		manager.appendMessage({ role: "user", content: text, timestamp: 2 });
	function partialWriteThenFail(): void {
		// The journal's write path calls only the buffer overload at this fault-injection seam.
		vi.mocked(fs.writeSync).mockImplementationOnce(((
			fd: number,
			buffer: Buffer,
			offset: number,
			length: number,
			position: number,
		) => {
			actual.writeSync(fd, buffer, offset, Math.min(length, 7), position);
			throw new Error("injected partial write");
		}) as unknown as typeof fs.writeSync);
	}

	it("batches appends at 200ms and flush acknowledges them once", () => {
		const { manager, file } = create();
		vi.useFakeTimers();
		vi.clearAllMocks();
		const original = fs.readFileSync(file, "utf8");
		append(manager, "one");
		append(manager, "two");
		append(manager, "three");
		expect(fs.readFileSync(file, "utf8")).toBe(original);
		vi.advanceTimersByTime(199);
		expect(fs.writeSync).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(fs.writeSync).toHaveBeenCalledOnce();
		expect(fs.fsyncSync).toHaveBeenCalledOnce();
		expect(loadEntriesFromFile(file)).toHaveLength(5);
		manager.flush();
		expect(fs.writeSync).toHaveBeenCalledOnce();
	});

	it("flush cancels the timer and close drains the final accepted entries", () => {
		const { manager, file } = create();
		vi.useFakeTimers();
		append(manager, "barrier");
		manager.flush();
		append(manager, "shutdown");
		manager.close();
		vi.advanceTimersByTime(500);
		expect(open(file).buildSessionContext().messages).toHaveLength(3);
		expect(() => append(manager, "closed")).toThrow("closed");
	});

	it("flush syncs an existing recovered prefix even when no new events were appended", () => {
		const { manager, file } = create();
		manager.close();
		const reader = open(file);
		reader.prepareForWrite();
		vi.clearAllMocks();
		reader.flush();
		expect(fs.fsyncSync).toHaveBeenCalledOnce();
	});

	it("opening a missing history path does not create directories or files", () => {
		const { manager, dir } = create();
		manager.close();
		const folder = join(dir, "uncreated");
		const reader = open(join(folder, "new.jsonl"));
		reader.close();
		expect(fs.existsSync(folder)).toBe(false);
	});

	it("serializes a queue snapshot so later extension mutations cannot change the durable batch", () => {
		const { manager, file } = create();
		const data = { value: 1 };
		manager.appendCustomEntry("snapshot", data);
		data.value = 99;
		manager.flush();
		expect(loadEntriesFromFile(file).at(-1)).toMatchObject({ data: { value: 1 } });
	});

	it("keeps readers independent while rejecting a second writer and recovery owner", () => {
		const { manager, file } = create();
		const reader = open(file);
		expect(reader.buildSessionContext().messages).toHaveLength(1);
		expect(() => append(reader, "conflict")).toThrow("already has a writer");
		expect(reader.getEntryCount()).toBe(1);
		expect(() => new SessionExecution(reader).recover()).toThrow("already has a writer");
		manager.close();
		append(reader, "after release");
		reader.flush();
		expect(loadEntriesFromFile(file)).toHaveLength(3);
	});

	it("rejects a stale reader even after the previous writer releases ownership", () => {
		const { manager, file } = create();
		const stale = open(file);
		append(manager, "newer");
		manager.close();
		expect(() => append(stale, "stale")).toThrow("changed since it was read");
		expect(stale.getEntryCount()).toBe(1);
		const current = open(file);
		append(current, "current");
		current.flush();
		expect(current.getEntryCount()).toBe(3);
	});

	it("releases an actual child-process lease on normal close and SIGKILL", async () => {
		const { manager, file } = create();
		manager.close();
		for (const mode of ["close", "kill"] as const) {
			const child = fork(fileURLToPath(new URL("./fixtures/session-writer.ts", import.meta.url)), [file], {
				execArgv: ["--import", new URL("../src/experimental/source-resolver.ts", import.meta.url).href],
				silent: true,
			});
			let errors = "";
			child.stderr?.on("data", (chunk) => {
				errors += chunk;
			});
			try {
				await new Promise<void>((resolve, reject) => {
					child.once("message", () => resolve());
					child.once("error", reject);
					child.once("exit", () => reject(new Error(errors || "Writer exited before acquisition")));
				});
				const reader = open(file);
				expect(reader.getEntryCount()).toBe(1);
				expect(() => reader.prepareForWrite()).toThrow("already has a writer");
				const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
				if (mode === "kill") child.kill("SIGKILL");
				else child.send("close");
				await exited;
				reader.prepareForWrite();
				reader.close();
			} finally {
				if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
			}
		}
	}, 20_000);

	it("history reads preserve a torn UTF-8 tail and only an owned recovery truncates it", () => {
		const { manager, file } = create();
		manager.close();
		const prefix = fs.readFileSync(file);
		fs.appendFileSync(file, Buffer.concat([Buffer.from('{"partial":"'), Buffer.from("中").subarray(0, 2)]));
		const torn = fs.readFileSync(file);
		expect(loadEntriesFromFile(file)).toHaveLength(2);
		const recovery = open(file);
		expect(fs.readFileSync(file)).toEqual(torn);
		new SessionExecution(recovery).recover();
		expect(fs.readFileSync(file)).toEqual(prefix);
	});

	it("terminates a complete final record only when opening a writer", () => {
		const { manager, file } = create();
		manager.close();
		const text = fs.readFileSync(file, "utf8").trimEnd();
		fs.writeFileSync(file, text);
		const reader = open(file);
		expect(fs.readFileSync(file, "utf8")).toBe(text);
		append(reader, "next");
		reader.flush();
		expect(loadEntriesFromFile(file)).toHaveLength(3);
	});

	it("recovers every complete prefix of a previous repair without duplicating results", () => {
		const dir = fs.mkdtempSync(join(tmpdir(), "pi-repair-prefix-"));
		dirs.push(dir);
		const seed = SessionManager.inMemory(dir);
		const execution = new SessionExecution(seed);
		execution.startTurn();
		execution.startStep();
		const request = seed.appendMessage(
			fauxAssistantMessage([fauxToolCall("write", {}, { id: "a" }), fauxToolCall("read", {}, { id: "b" })]),
		);
		execution.observeMessage(seed.getEntry(request)!);
		execution.beforeTool("a");
		const original = seed.getEntries();
		execution.recover();
		const closers = seed.getEntries().slice(original.length);
		expect(closers).toHaveLength(4);
		for (let count = 0; count <= closers.length; count++) {
			const file = join(dir, `prefix-${count}.jsonl`);
			fs.writeFileSync(
				file,
				`${[seed.getHeader(), ...original, ...closers.slice(0, count)]
					.map((entry) => JSON.stringify(entry))
					.join("\n")}\n`,
			);
			const recovery = open(file);
			expect(new SessionExecution(recovery).recover()).toBe(count < closers.length);
			expect(
				recovery.buildSessionContext().messages.filter((message) => message.role === "toolResult"),
			).toHaveLength(2);
			recovery.close();
			const again = open(file);
			expect(new SessionExecution(again).recover()).toBe(false);
			again.close();
		}
	});

	it("rolls back partial writes, retains the batch, and blocks appends until an explicit retry", () => {
		const { manager, file } = create();
		const prefix = fs.readFileSync(file);
		append(manager, "retained");
		partialWriteThenFail();
		expect(() => manager.flush()).toThrow("partial write");
		expect(fs.readFileSync(file)).toEqual(prefix);
		expect(() => append(manager, "blocked")).toThrow("partial write");
		manager.flush();
		expect(open(file).buildSessionContext().messages).toHaveLength(2);
	});

	it("rolls back a failed fsync and retries the batch exactly once", () => {
		const { manager, file } = create();
		const prefix = fs.readFileSync(file);
		append(manager, "fsync");
		vi.mocked(fs.fsyncSync).mockImplementationOnce(() => {
			throw new Error("injected fsync failure");
		});
		expect(() => manager.flush()).toThrow("fsync failure");
		expect(fs.readFileSync(file)).toEqual(prefix);
		manager.flush();
		manager.flush();
		expect(loadEntriesFromFile(file)).toHaveLength(3);
	});
	it("reports a failed selection sync and blocks effects until its accepted selection is flushed", () => {
		const { manager, file } = create();
		const selected = manager.getLeafId()!;
		const previous = append(manager, "later");
		manager.flush();
		vi.mocked(fs.fsyncSync).mockImplementationOnce(() => {
			throw new Error("selection sync failed");
		});
		expect(() => manager.branch(selected)).toThrow("selection sync failed");
		expect(open(file).getLeafId()).toBe(previous);
		expect(() => append(manager, "blocked")).toThrow("selection sync failed");
		manager.flush();
		expect(open(file).getLeafId()).toBe(selected);
		expect(loadEntriesFromFile(file).filter((entry) => entry.type === "leaf")).toHaveLength(1);
	});

	it("latches a timer failure, retains its batch, and pauses automatic retries", () => {
		const { manager, file } = create();
		vi.useFakeTimers();
		append(manager, "timer failure");
		partialWriteThenFail();
		vi.advanceTimersByTime(200);
		const writes = vi.mocked(fs.writeSync).mock.calls.length;
		vi.advanceTimersByTime(5_000);
		expect(fs.writeSync).toHaveBeenCalledTimes(writes);
		expect(() => append(manager, "blocked")).toThrow("partial write");
		manager.flush();
		expect(loadEntriesFromFile(file)).toHaveLength(3);
	});

	it("fences a writer after failed rollback, releases it on close, and permits fresh recovery", () => {
		const { manager, file } = create();
		append(manager, "poisoned");
		partialWriteThenFail();
		vi.mocked(fs.ftruncateSync).mockImplementationOnce(() => {
			throw new Error("injected rollback failure");
		});
		expect(() => manager.flush()).toThrow(AggregateError);
		const writes = vi.mocked(fs.writeSync).mock.calls.length;
		expect(() => manager.flush()).toThrow("rollback failed");
		expect(fs.writeSync).toHaveBeenCalledTimes(writes);
		expect(() => manager.close()).toThrow("rollback failed");
		const recovery = open(file);
		recovery.prepareForWrite();
		expect(loadEntriesFromFile(file)).toHaveLength(2);
	});

	it("does not publish a partially created file when the initial sync fails", () => {
		const dir = fs.mkdtempSync(join(tmpdir(), "pi-publish-"));
		dirs.push(dir);
		const manager = SessionManager.create(dir, dir);
		managers.push(manager);
		append(manager, "initial");
		vi.mocked(fs.fsyncSync).mockImplementationOnce(() => {
			throw new Error("initial sync failure");
		});
		expect(() => manager.flush()).toThrow("initial sync failure");
		expect(fs.existsSync(manager.getSessionFile()!)).toBe(false);
		expect(fs.readdirSync(dir).some((name) => name.endsWith(".tmp"))).toBe(false);
		manager.flush();
		expect(loadEntriesFromFile(manager.getSessionFile()!)).toHaveLength(2);
	});

	it("fences a close failure after durable append instead of replaying the same accepted batch", () => {
		const { manager, file } = create();
		append(manager, "durable before close error");
		vi.mocked(fs.closeSync).mockImplementationOnce((fd) => {
			actual.closeSync(fd);
			throw new Error("injected close failure");
		});
		expect(() => manager.flush()).toThrow("close failure");
		expect(() => manager.flush()).toThrow("close failure");
		expect(() => manager.close()).toThrow("close failure");
		const recovery = open(file);
		recovery.prepareForWrite();
		recovery.flush();
		expect(loadEntriesFromFile(file)).toHaveLength(3);
	});

	it("rejects interior corruption without changing its bytes", () => {
		const { manager, file } = create();
		manager.close();
		fs.appendFileSync(file, "not JSON\n");
		const before = fs.readFileSync(file);
		const reader = open(file);
		expect(reader.getEntryCount()).toBe(1);
		expect(() => reader.prepareForWrite()).toThrow("Malformed session JSONL");
		expect(fs.readFileSync(file)).toEqual(before);
	});

	it("forks a legacy snapshot after in-memory migration without changing the source", () => {
		const { manager, file, dir } = create();
		manager.close();
		const entries = loadEntriesFromFile(file);
		if (entries[0].type !== "session") throw new Error("Invalid fixture");
		entries[0].version = 2;
		const legacy = `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`;
		fs.writeFileSync(file, legacy);
		const history = open(file);
		history.close();
		expect(fs.readFileSync(file, "utf8")).toBe(legacy);
		const fork = SessionManager.forkFrom(file, dir, dir);
		managers.push(fork);
		expect(fork.getHeader()?.version).toBe(3);
		expect(fork.buildSessionContext().messages).toHaveLength(1);
		expect(fs.readFileSync(file, "utf8")).toBe(legacy);
	});

	it.each(["corruption", "future version"])("does not hide source %s by assigning a fork a fresh header", (kind) => {
		const { manager, file, dir } = create();
		manager.close();
		if (kind === "corruption") fs.appendFileSync(file, "corrupt\n");
		else {
			const entries = loadEntriesFromFile(file);
			if (entries[0].type !== "session") throw new Error("Invalid fixture");
			entries[0].version = 999;
			fs.writeFileSync(file, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`);
		}
		expect(() => SessionManager.forkFrom(file, dir, dir)).toThrow();
	});

	it.each(["duplicate", "missing", "cycle", "version"] as const)(
		"rejects %s log structure before execution",
		(kind) => {
			const { manager, file } = create();
			manager.close();
			const entries = loadEntriesFromFile(file);
			const header = entries[0];
			const entry = entries[1];
			if (header.type !== "session" || entry.type === "session" || entry.type === "leaf")
				throw new Error("Invalid fixture");
			if (kind === "duplicate") entries.push({ ...entry });
			else if (kind === "version") header.version = 999;
			else entry.parentId = kind === "cycle" ? entry.id : "missing";
			fs.writeFileSync(file, `${entries.map((value) => JSON.stringify(value)).join("\n")}\n`);
			const before = fs.readFileSync(file);
			expect(() => open(file).prepareForWrite()).toThrow();
			expect(fs.readFileSync(file)).toEqual(before);
		},
	);
});
