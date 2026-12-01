/** Share Pi path resolution and realpath containment checks across task file reads and writes. */
import { realpath } from "node:fs/promises";
import { dirname, isAbsolute, relative } from "node:path";
import { resolveToCwd } from "./tools/path-utils.ts";

/** Reject lexical escapes and existing symlink ancestors outside the workspace, including new targets. */
export async function assertTaskWorkspacePath(cwd: string, path: string): Promise<void> {
	const root = await realpath(cwd);
	let existing = resolveToCwd(path, cwd);
	const lexical = relative(resolveToCwd(".", cwd), existing);
	if (escapes(lexical)) throw new Error("File is outside the task workspace");
	while (true) {
		try {
			const target = await realpath(existing);
			if (escapes(relative(root, target))) throw new Error("File resolves outside the task workspace");
			return;
		} catch (error) {
			// Filesystem errors are a trust boundary; only a missing path permits examining its parent.
			if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
			existing = dirname(existing);
		}
	}
}

function escapes(path: string): boolean {
	return path === ".." || path.startsWith("../") || path.startsWith("..\\") || isAbsolute(path);
}
