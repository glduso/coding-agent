/** Pure streaming JSONL reads: history discovery never repairs files or acquires a writer. */
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readSync } from "node:fs";
import { StringDecoder } from "node:string_decoder";
import type { FileEntry } from "./session-manager.ts";

export interface SessionFileSnapshot {
	entries: FileEntry[];
	revision: string | null;
	bytes: number;
	completeBytes: number;
	tail: "none" | "newline" | "truncate";
	invalidLines: number[];
}

/** A writer or fork may use a torn tail's complete prefix, but must not silently omit interior corruption. */
export function assertSessionFilePrefix(snapshot: SessionFileSnapshot): void {
	const interior = snapshot.invalidLines.find(
		(line) => snapshot.tail !== "truncate" || line !== snapshot.invalidLines.at(-1),
	);
	if (interior !== undefined) throw new Error(`Malformed session JSONL at line ${interior}`);
}

/** Read the physical prefix without changing a byte. A writer decides whether a tail may be repaired. */
export function readSessionFile(path: string): SessionFileSnapshot {
	const snapshot: SessionFileSnapshot = {
		entries: [],
		revision: null,
		bytes: 0,
		completeBytes: 0,
		tail: "none",
		invalidLines: [],
	};
	if (!existsSync(path)) return snapshot;
	const digest = createHash("sha256");
	const fd = openSync(path, "r");
	let pending = "";
	let lineNumber = 0;
	const parse = (line: string): boolean => {
		lineNumber++;
		if (!line.trim()) return true;
		try {
			const value: unknown = JSON.parse(line);
			if (!value || typeof value !== "object" || !("type" in value) || typeof value.type !== "string")
				throw new Error("Invalid session record");
			// History reads are intentionally tolerant; execution validates the complete owned prefix separately.
			snapshot.entries.push(value as FileEntry);
			return true;
		} catch {
			snapshot.invalidLines.push(lineNumber);
			return false;
		}
	};
	try {
		const decoder = new StringDecoder("utf8");
		const buffer = Buffer.allocUnsafe(1024 * 1024);
		while (true) {
			const count = readSync(fd, buffer, 0, buffer.length, null);
			if (!count) break;
			const bytes = buffer.subarray(0, count);
			digest.update(bytes);
			const newline = bytes.lastIndexOf(10);
			if (newline !== -1) snapshot.completeBytes = snapshot.bytes + newline + 1;
			snapshot.bytes += count;
			const text = decoder.write(bytes);
			let start = 0;
			let end = text.indexOf("\n");
			while (end !== -1) {
				parse(pending + text.slice(start, end));
				pending = "";
				start = end + 1;
				end = text.indexOf("\n", start);
			}
			pending += text.slice(start);
		}
		pending += decoder.end();
		if (pending) snapshot.tail = parse(pending) ? "newline" : "truncate";
		snapshot.revision = digest.digest("hex");
	} finally {
		closeSync(fd);
	}
	return snapshot;
}
