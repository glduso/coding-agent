import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type MemoryWrite, ProjectMemory } from "../src/core/project-memory.ts";
import { acquireSessionLease } from "../src/core/session-lease.ts";

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof fs>();
	return { ...actual, writeFileSync: vi.fn(actual.writeFileSync), fsyncSync: vi.fn(actual.fsyncSync) };
});
const actual = await vi.importActual<typeof fs>("node:fs");

describe("project memory storage", () => {
	let root: string;
	let directory: string;
	let memory: ProjectMemory;
	beforeEach(() => {
		vi.mocked(fs.writeFileSync).mockImplementation(actual.writeFileSync);
		vi.mocked(fs.fsyncSync).mockImplementation(actual.fsyncSync);
		root = fs.mkdtempSync(join(tmpdir(), "pi-memory-"));
		directory = join(root, "store");
		memory = new ProjectMemory(join(root, "project"), directory);
	});
	afterEach(() => {
		vi.restoreAllMocks();
		fs.rmSync(root, { recursive: true, force: true });
	});
	const note = (revision: string | null = null, name = "Build"): Extract<MemoryWrite, { action: "upsert" }> => ({
		action: "upsert",
		name,
		entityType: "workflow",
		observations: ["Use npm run check", "Use npm run check"],
		expectedRevision: revision,
	});
	it("reads empty memory without creating storage, then persists across new instances", () => {
		expect(memory.search("", 10)).toMatchObject({ revision: null, total: 0 });
		expect(fs.existsSync(directory)).toBe(false);
		const first = memory.write(note(), "session-a");
		const next = new ProjectMemory(memory.project, directory);
		expect(next.read()).toEqual(first);
		expect(first.entries[0]).toMatchObject({
			name: "Build",
			observations: ["Use npm run check"],
			sourceSessionId: "session-a",
		});
	});
	it("reuses case-insensitive entity/type/observation search and bounds excerpts", () => {
		let snapshot = memory.write(note(), "session");
		snapshot = memory.write(
			{ ...note(snapshot.revision, "Formatting"), observations: ["中文😀".repeat(400)] },
			"session",
		);
		expect(memory.search("BUILD").entries[0].name).toBe("Build");
		expect(memory.search("WORKFLOW").total).toBe(2);
		expect(memory.search("npm run").total).toBe(1);
		expect(memory.search("中文").entries[0].excerpt.length).toBeLessThanOrEqual(600);
		expect(memory.search("中文").entries[0].excerpt).not.toContain("�");
		expect(memory.search("", 1).entries).toHaveLength(1);
	});
	it("replaces and deletes only the named entity using a fresh revision", () => {
		const first = memory.write(note(), "session-a");
		const updated = memory.write({ ...note(first.revision), observations: ["Use pnpm check"] }, "session-b");
		expect(updated.entries).toHaveLength(1);
		expect(updated.entries[0]).toMatchObject({ observations: ["Use pnpm check"], sourceSessionId: "session-b" });
		const deleted = memory.write(
			{ action: "delete", name: "Build", expectedRevision: updated.revision },
			"session-b",
		);
		expect(deleted.entries).toEqual([]);
		expect(new ProjectMemory(memory.project, directory).read()).toEqual(deleted);
	});
	it("rejects stale cross-session updates rather than overwriting newer memory", () => {
		const first = memory.write(note(), "session-a");
		const other = new ProjectMemory(memory.project, directory);
		other.write(note(first.revision, "Testing"), "session-b");
		const before = fs.readFileSync(memory.file);
		expect(() => memory.write(note(first.revision, "Stale"), "session-a")).toThrow("Memory changed");
		expect(fs.readFileSync(memory.file)).toEqual(before);
	});
	it("isolates explicit directories, including paths with the same Pi session-directory encoding", () => {
		const left = new ProjectMemory(join(root, "a-b/c"), directory);
		const right = new ProjectMemory(join(root, "a/b-c"), directory);
		left.write(note(), "session");
		expect(left.file).not.toBe(right.file);
		expect(right.read()).toEqual({ revision: null, entries: [] });
		if (process.platform === "win32")
			expect(new ProjectMemory(left.project.toUpperCase(), directory).file).toBe(left.file);
	});
	it("rejects malformed, foreign and duplicate records without resetting or overwriting them", () => {
		const initial = memory.write(note(), "session");
		const valid = fs.readFileSync(memory.file, "utf8");
		const header = valid.split("\n")[0];
		const entry = valid.split("\n")[1];
		for (const bad of [
			"{broken",
			`${header}\n{broken\n`,
			`${header}\n${entry}\n${entry}\n`,
			valid.replace('"version":1', '"version":999'),
		]) {
			fs.writeFileSync(memory.file, bad);
			expect(() => memory.read()).toThrow();
			expect(() => memory.write(note(initial.revision), "session")).toThrow();
			expect(fs.readFileSync(memory.file, "utf8")).toBe(bad);
		}
		const foreign = new ProjectMemory(join(root, "foreign"), directory);
		fs.writeFileSync(memory.file, valid);
		fs.copyFileSync(memory.file, foreign.file);
		expect(() => foreign.read()).toThrow("foreign");
	});
	it("preserves the old snapshot on a staging write failure and releases the lease", () => {
		const first = memory.write(note(), "session");
		const before = fs.readFileSync(memory.file);
		vi.mocked(fs.writeFileSync).mockImplementationOnce(() => {
			throw new Error("disk full");
		});
		expect(() => memory.write(note(first.revision, "New"), "session")).toThrow("disk full");
		expect(fs.readFileSync(memory.file)).toEqual(before);
		expect(fs.readdirSync(directory).some((name) => name.endsWith(".tmp"))).toBe(false);
		expect(memory.write(note(first.revision, "Retry"), "session").entries).toHaveLength(2);
	});
	it("refuses another writer while keeping memory readable", () => {
		const first = memory.write(note(), "session");
		const lease = acquireSessionLease(memory.file);
		try {
			expect(memory.read()).toEqual(first);
			expect(() => memory.write(note(first.revision), "session")).toThrow("writer");
		} finally {
			lease.release();
		}
		expect(memory.write(note(first.revision, "After release"), "session").entries).toHaveLength(2);
	});
	it("does not publish unsynced staging data when fsync fails", () => {
		const first = memory.write(note(), "session");
		const before = fs.readFileSync(memory.file);
		vi.mocked(fs.fsyncSync).mockImplementationOnce(() => {
			throw new Error("sync failed");
		});
		expect(() => memory.write(note(first.revision, "Unsynced"), "session")).toThrow("sync failed");
		expect(fs.readFileSync(memory.file)).toEqual(before);
		expect(fs.readdirSync(directory).some((name) => name.endsWith(".tmp"))).toBe(false);
		expect(memory.write(note(first.revision, "Retry"), "session").entries).toHaveLength(2);
	});
	it("rejects oversized storage and unsafe symlink targets", () => {
		memory.write(note(), "session");
		fs.writeFileSync(memory.file, "x".repeat(512 * 1024 + 1));
		expect(() => memory.read()).toThrow("512 KiB");
		fs.unlinkSync(memory.file);
		const outside = join(root, "outside");
		fs.mkdirSync(outside);
		const other = new ProjectMemory(memory.project, outside);
		other.write(note(), "session");
		// Directory junctions are available without file-symlink privileges on Windows.
		fs.symlinkSync(outside, memory.file, "junction");
		expect(() => memory.read()).toThrow("outside");
		expect(() => memory.write(note(), "session")).toThrow("outside");
	});
});
