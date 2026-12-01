import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.ts";
import { ProjectSessionManager } from "../src/core/project-session-manager.ts";
import { SessionManager } from "../src/core/session-manager.ts";
import { TaskPlanController } from "../src/core/task-plan.ts";

describe("directory-scoped projects and native sessions", () => {
	let root: string;
	let agentDir: string;
	let clock = 1000;
	const managers: SessionManager[] = [];
	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "pi-project-session-"));
		agentDir = join(root, "agent");
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
	});
	afterEach(() => {
		for (const manager of managers.splice(0)) manager.close();
		vi.unstubAllEnvs();
		rmSync(root, { recursive: true, force: true });
	});
	function project(path: string, sessionDir?: string) {
		const cwd = join(root, path);
		mkdirSync(cwd, { recursive: true });
		return new ProjectSessionManager(cwd, sessionDir);
	}
	function save(project: ProjectSessionManager, id: string, content = id) {
		const manager = project.createSession({ id });
		manager.appendMessage({ role: "user", content, timestamp: clock++ });
		manager.close();
		return manager.getSessionFile()!;
	}
	it("discovers empty projects without creating storage, files, or a separate project registry", async () => {
		const current = project("empty");
		expect(await current.listSessions()).toEqual([]);
		expect(await ProjectSessionManager.listProjects()).toEqual([]);
		expect(existsSync(agentDir)).toBe(false);
	});
	it("keeps contexts and task state independent between sessions in one project", async () => {
		const current = project("same");
		const first = current.createSession({ id: "first" });
		managers.push(first);
		first.appendMessage({ role: "user", content: "only first", timestamp: clock++ });
		new TaskPlanController(first).create("task belonging to first");
		const second = current.createSession({ id: "second" });
		managers.push(second);
		second.appendMessage({ role: "user", content: "only second", timestamp: clock++ });
		second.flush();
		expect(second.buildSessionContext().messages).toHaveLength(1);
		expect(new TaskPlanController(second).state).toBeNull();
		expect(new TaskPlanController(first).state?.request).toBe("task belonging to first");
		expect((await current.listSessions()).map((session) => session.id)).toEqual(["second", "first"]);
	});
	it("isolates projects sharing a flat custom session directory and exact ID", async () => {
		const storage = join(root, "shared");
		const first = project("first", storage);
		const second = project("second", storage);
		const firstPath = save(first, "same-id", "first project");
		save(second, "same-id", "second project");
		expect((await first.listSessions()).map((session) => session.path)).toEqual([firstPath]);
		const opened = await first.openSessionById("same-id");
		managers.push(opened);
		expect(opened.getCwd()).toBe(first.cwd);
		expect(await ProjectSessionManager.listProjects(storage)).toMatchObject([
			{ cwd: second.cwd, sessionCount: 1 },
			{ cwd: first.cwd, sessionCount: 1 },
		]);
	});
	it("does not mix default buckets whose encoded paths collide", async () => {
		const first = project("a-b/c");
		const second = project("a/b-c");
		const firstPath = save(first, "first");
		save(second, "second");
		const all = await SessionManager.listAll();
		expect(all).toHaveLength(2);
		expect((await first.listSessions()).map((session) => session.id)).toEqual(["first"]);
		const recent = await first.continueRecent();
		managers.push(recent);
		expect(recent.getSessionFile()).toBe(firstPath);
		await expect(first.openSessionById("second")).rejects.toThrow("not found in project");
	});
	it("treats an explicitly selected subdirectory as its own project even inside a Git repository", async () => {
		const top = project("repo");
		mkdirSync(join(top.cwd, ".git"));
		const sub = project("repo/src");
		save(top, "top");
		save(sub, "sub");
		expect((await top.listSessions()).map((session) => session.id)).toEqual(["top"]);
		expect((await ProjectSessionManager.listProjects()).map((item) => item.cwd)).toEqual([sub.cwd, top.cwd]);
	});
	it("uses Pi's normalized directory identity without a new project ID", async () => {
		const current = project("normalized");
		save(current, "saved");
		const alias = new ProjectSessionManager(join(current.cwd, "..", "normalized", "."));
		expect(alias.cwd).toBe(current.cwd);
		expect((await alias.listSessions()).map((session) => session.id)).toEqual(["saved"]);
	});
	it.skipIf(process.platform !== "win32")(
		"groups Windows case variants and finds sessions in both physical buckets",
		async () => {
			const current = project("case");
			save(current, "lower");
			const uppercase = new ProjectSessionManager(current.cwd.toUpperCase());
			save(uppercase, "upper");
			expect((await current.listSessions()).map((session) => session.id)).toEqual(["upper", "lower"]);
			expect(await ProjectSessionManager.listProjects()).toMatchObject([{ sessionCount: 2 }]);
		},
	);
	it("opens history read-only while another instance retains execution ownership", () => {
		const current = project("reader");
		const writer = current.createSession();
		managers.push(writer);
		writer.appendMessage({ role: "user", content: "saved", timestamp: clock++ });
		writer.flush();
		const path = writer.getSessionFile()!;
		const before = readFileSync(path);
		const reader = current.openSession(path);
		managers.push(reader);
		expect(reader.buildSessionContext().messages).toHaveLength(1);
		expect(() => reader.prepareForWrite()).toThrow();
		expect(readFileSync(path)).toEqual(before);
	});
	it("rejects a foreign project file before modifying it or acquiring its writer", () => {
		const first = project("one");
		const second = project("two");
		const path = save(second, "foreign");
		const before = readFileSync(path);
		expect(() => first.openSession(path)).toThrow("another project");
		expect(readFileSync(path)).toEqual(before);
	});
	it("requires a file path when copies make an exact ID ambiguous", async () => {
		const current = project("duplicates");
		const path = save(current, "same");
		const extra = join(agentDir, "sessions", "imported");
		mkdirSync(extra);
		copyFileSync(path, join(extra, "copy.jsonl"));
		await expect(current.openSessionById("same")).rejects.toThrow("Ambiguous session ID");
		const selected = current.openSession(path);
		managers.push(selected);
		expect(selected.getSessionId()).toBe("same");
	});
	it("continues the latest conversation in this project, or creates a fresh session for an empty project", async () => {
		const current = project("recent");
		save(current, "old");
		const path = save(current, "latest");
		const recent = await current.continueRecent();
		managers.push(recent);
		expect(recent.getSessionFile()).toBe(path);
		const empty = project("other");
		const fresh = await empty.continueRecent();
		managers.push(fresh);
		expect(fresh.getCwd()).toBe(empty.cwd);
		expect(fresh.getEntryCount()).toBe(0);
	});
	it("rejects missing directories, file projects, and nonexistent/empty session files without publishing them", () => {
		const file = join(root, "file");
		writeFileSync(file, "");
		expect(() => new ProjectSessionManager(join(root, "missing"))).toThrow();
		expect(() => new ProjectSessionManager(file)).toThrow("not a directory");
		const current = project("valid");
		expect(() => current.openSession(file)).toThrow("existing session file");
		const missing = join(root, "missing.jsonl");
		expect(() => current.openSession(missing)).toThrow();
		expect(existsSync(missing)).toBe(false);
		expect(existsSync(agentDir)).toBe(false);
	});
	it("propagates cancellation without changing the catalog", async () => {
		const current = project("cancel");
		const signal = AbortSignal.abort();
		await expect(current.listSessions(signal)).rejects.toThrow();
		await expect(ProjectSessionManager.listProjects(undefined, signal)).rejects.toThrow();
		expect(existsSync(agentDir)).toBe(false);
	});
});
