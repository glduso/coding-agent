/** Directory-based projects over Pi's existing session headers and discovery, without a second catalog. */
import { statSync } from "node:fs";
import { basename } from "node:path";
import { getPathComparisonKey, pathsEqual, resolvePath } from "../utils/paths.ts";
import { type NewSessionOptions, type SessionInfo, SessionManager } from "./session-manager.ts";

export interface ProjectInfo {
	cwd: string;
	name: string;
	sessionCount: number;
	modified: Date;
}

/** Scope creation and history lookup to an explicitly selected project directory. Runtime switching stays with Pi. */
export class ProjectSessionManager {
	readonly cwd: string;
	private readonly sessionDir: string | undefined;

	constructor(directory: string, sessionDir?: string) {
		this.cwd = resolvePath(directory);
		if (!statSync(this.cwd).isDirectory()) throw new Error(`Project is not a directory: ${this.cwd}`);
		this.sessionDir = sessionDir ? resolvePath(sessionDir) : undefined;
	}

	/** Create an independent native session; no previous task state or context is copied. */
	createSession(options?: NewSessionOptions): SessionManager {
		return SessionManager.create(this.cwd, this.sessionDir, options);
	}

	/** List matching headers, even when encoded directory names collide or a shared session directory is used. */
	async listSessions(signal?: AbortSignal): Promise<SessionInfo[]> {
		// Pi's all-session scan is read-only. list(cwd) would create the default directory during discovery.
		const sessions = await SessionManager.listAll(this.sessionDir, undefined, signal);
		return sessions.filter((session) => session.cwd && pathsEqual(session.cwd, this.cwd));
	}

	/** Open an existing project session as a history snapshot; execution must still claim the native writer lease. */
	openSession(path: string): SessionManager {
		const resolved = resolvePath(path);
		const stats = statSync(resolved);
		if (!stats.isFile() || stats.size === 0) throw new Error(`Not an existing session file: ${resolved}`);
		const manager = SessionManager.open(resolved, this.sessionDir);
		if (!manager.getHeader()?.cwd || !pathsEqual(manager.getCwd(), this.cwd)) {
			manager.close();
			throw new Error(
				`Session belongs to another project; select its directory or resume it without --project: ${resolved}`,
			);
		}
		return manager;
	}

	/** Resolve exact IDs only within this project; an ambiguous copied ID requires selecting its file explicitly. */
	async openSessionById(id: string, signal?: AbortSignal): Promise<SessionManager> {
		const matches = (await this.listSessions(signal)).filter((session) => session.id === id);
		if (matches.length === 0) throw new Error(`Session ID not found in project ${this.cwd}: ${id}`);
		if (matches.length > 1) throw new Error(`Ambiguous session ID; use --session <file>: ${id}`);
		return this.openSession(matches[0].path);
	}

	/** Continue this project's latest session, or start an independent session if it has no history. */
	async continueRecent(signal?: AbortSignal): Promise<SessionManager> {
		const latest = (await this.listSessions(signal))[0];
		return latest ? this.openSession(latest.path) : this.createSession();
	}

	/** Derive projects with saved sessions from header cwd values; unsaved projects need no registry entry. */
	static async listProjects(sessionDir?: string, signal?: AbortSignal): Promise<ProjectInfo[]> {
		const projects = new Map<string, ProjectInfo>();
		for (const session of await SessionManager.listAll(sessionDir, undefined, signal)) {
			if (!session.cwd) continue;
			const cwd = resolvePath(session.cwd);
			const key = getPathComparisonKey(cwd);
			const project = projects.get(key);
			if (project) {
				project.sessionCount++;
				if (session.modified > project.modified) project.modified = session.modified;
			} else {
				projects.set(key, { cwd, name: basename(cwd) || cwd, sessionCount: 1, modified: session.modified });
			}
		}
		return [...projects.values()].sort((left, right) => right.modified.getTime() - left.modified.getTime());
	}
}
