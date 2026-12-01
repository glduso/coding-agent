import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.ts";
import { ProjectSessionManager } from "../src/core/project-session-manager.ts";

const execFileAsync = promisify(execFile);
const cli = fileURLToPath(new URL("../src/task-cli.ts", import.meta.url));
const resolver = new URL("../src/experimental/source-resolver.ts", import.meta.url).href;

describe("task CLI project selection and read-only history", () => {
	let root: string;
	let agentDir: string;
	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "pi-project-cli-"));
		agentDir = join(root, "profile");
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
	});
	afterEach(() => {
		vi.unstubAllEnvs();
		rmSync(root, { recursive: true, force: true });
	});
	async function run(args: string[]) {
		return execFileAsync(process.execPath, ["--import", resolver, cli, ...args], {
			cwd: root,
			env: { ...process.env, [ENV_AGENT_DIR]: agentDir, PI_OFFLINE: "1" },
			windowsHide: true,
			encoding: "utf8",
			timeout: 20_000,
		});
	}
	function save(path: string, id: string) {
		mkdirSync(path, { recursive: true });
		const manager = new ProjectSessionManager(path).createSession({ id });
		manager.appendMessage({
			role: "user",
			content: "transcript text should not be printed by metadata listing",
			timestamp: Date.now(),
		});
		manager.close();
		return manager.getSessionFile()!;
	}
	it("shows project flags without creating profile storage or requiring a configured model", async () => {
		const result = await run(["--help"]);
		expect(result.stdout).toContain("--project");
		expect(result.stdout).toContain("--list-projects");
		expect(existsSync(agentDir)).toBe(false);
	});
	it("lists an explicit project's session metadata without model setup or log mutation", async () => {
		const first = join(root, "first");
		const second = join(root, "second");
		const file = save(first, "first-id");
		save(second, "second-id");
		const before = readFileSync(file);
		const result = await run(["--project", first, "--list-sessions"]);
		const sessions = JSON.parse(result.stdout) as Array<{ id: string; cwd: string }>;
		expect(sessions).toHaveLength(1);
		expect(sessions[0]).toMatchObject({ id: "first-id", cwd: first });
		expect(result.stdout).not.toContain("transcript text should not be printed");
		expect(readFileSync(file)).toEqual(before);
		expect(existsSync(join(agentDir, "auth.json"))).toBe(false);
	});
	it("derives the project catalog from existing session headers", async () => {
		const first = join(root, "first");
		const second = join(root, "second");
		save(first, "one");
		save(first, "two");
		save(second, "three");
		const projects = JSON.parse((await run(["--list-projects"])).stdout) as Array<{
			cwd: string;
			sessionCount: number;
		}>;
		expect(projects).toHaveLength(2);
		expect(projects.find((project) => project.cwd === first)?.sessionCount).toBe(2);
		expect(projects.find((project) => project.cwd === second)?.sessionCount).toBe(1);
	});
	it("does not create an empty session bucket when listing a new project", async () => {
		const path = join(root, "empty");
		mkdirSync(path);
		expect(JSON.parse((await run(["--project", path, "--list-sessions"])).stdout)).toEqual([]);
		expect(existsSync(agentDir)).toBe(false);
	});
	it("rejects resuming another project's file when --project is explicit", async () => {
		const selected = join(root, "selected");
		mkdirSync(selected);
		const foreign = save(join(root, "foreign"), "foreign");
		const before = readFileSync(foreign);
		await expect(run(["--project", selected, "--session", foreign])).rejects.toMatchObject({
			code: 1,
			stderr: expect.stringContaining("another project"),
		});
		expect(readFileSync(foreign)).toEqual(before);
	});
	it("refuses an exact ID found only in another project before model setup", async () => {
		const selected = join(root, "selected");
		mkdirSync(selected);
		save(join(root, "foreign"), "foreign");
		await expect(run(["--project", selected, "--session-id", "foreign"])).rejects.toMatchObject({
			code: 1,
			stderr: expect.stringContaining("not found in project"),
		});
	});
	it.each([
		["--session", "one", "--continue"],
		["--session-id", "id", "--session", "two"],
		["--list-projects", "--list-sessions"],
		["--list-sessions", "--continue"],
	])("rejects conflicting startup modes %j without creating storage", async (...args) => {
		await expect(run(args)).rejects.toMatchObject({ code: 1 });
		expect(existsSync(agentDir)).toBe(false);
	});
});
