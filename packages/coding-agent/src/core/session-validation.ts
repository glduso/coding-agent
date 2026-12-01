/** Validate stored native records and their append-ordered parent graph before granting execution ownership. */
import { Type } from "typebox";
import { Check } from "typebox/value";
import type { FileEntry, SessionLeafSelection } from "./session-manager.ts";

const pointer = Type.Union([Type.String({ minLength: 1 }), Type.Null()]);
const leafSchema = Type.Object({
	type: Type.Literal("leaf"),
	version: Type.Literal(1),
	leafId: pointer,
	fromId: pointer,
	sessionId: Type.String({ minLength: 1 }),
	sessionFile: Type.Optional(Type.String()),
	timestamp: Type.String(),
});

/** Navigation records are file input: both pointers must refer to an already appended entry or root. */
export function validateLeafSelection(entry: SessionLeafSelection, seen: { has(id: string): boolean }): void {
	if (!Check(leafSchema, entry)) throw new Error("Invalid or unsupported leaf selection");
	for (const id of [entry.leafId, entry.fromId])
		if (id !== null && !seen.has(id)) throw new Error(`Leaf selection references missing entry: ${id}`);
}

const base = {
	id: Type.String({ minLength: 1 }),
	parentId: Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
	timestamp: Type.String(),
};
const entrySchema = Type.Union([
	Type.Object({
		...base,
		type: Type.Literal("message"),
		message: Type.Union([
			Type.Object({ role: Type.String(), content: Type.Union([Type.String(), Type.Array(Type.Unknown())]) }),
			Type.Object({ role: Type.Literal("bashExecution"), command: Type.String(), output: Type.String() }),
		]),
	}),
	Type.Object({ ...base, type: Type.Literal("custom"), customType: Type.String() }),
	Type.Object({
		...base,
		type: Type.Literal("custom_message"),
		customType: Type.String(),
		content: Type.Union([Type.String(), Type.Array(Type.Unknown())]),
		display: Type.Boolean(),
	}),
	Type.Object({ ...base, type: Type.Literal("model_change"), provider: Type.String(), modelId: Type.String() }),
	Type.Object({ ...base, type: Type.Literal("thinking_level_change"), thinkingLevel: Type.String() }),
	Type.Object({
		...base,
		type: Type.Literal("usage"),
		kind: Type.String(),
		provider: Type.String(),
		model: Type.String(),
		usage: Type.Object({}),
	}),
	Type.Object({
		...base,
		type: Type.Literal("compaction"),
		summary: Type.String(),
		firstKeptEntryId: Type.String(),
		tokensBefore: Type.Number(),
	}),
	Type.Object({ ...base, type: Type.Literal("branch_summary"), fromId: Type.String(), summary: Type.String() }),
	Type.Object({
		...base,
		type: Type.Literal("context_edit"),
		targetId: Type.String(),
		replacement: Type.Union([
			Type.Null(),
			Type.Object({ content: Type.Union([Type.String(), Type.Array(Type.Unknown())]) }),
		]),
	}),
	Type.Object({ ...base, type: Type.Literal("label"), targetId: Type.String(), label: Type.Optional(Type.String()) }),
	Type.Object({ ...base, type: Type.Literal("session_info"), name: Type.Optional(Type.String()) }),
]);

/** File contents are a trust boundary; parents must precede children, preventing cycles and missing chains. */
export function validateSessionGraph(entries: readonly FileEntry[]): void {
	const header = entries[0];
	if (!header || header.type !== "session" || typeof header.id !== "string" || !header.id || header.version !== 3)
		throw new Error("Invalid or unsupported session header");
	const seen = new Set<string>();
	for (const entry of entries.slice(1)) {
		if (entry.type === "leaf") {
			validateLeafSelection(entry, seen);
			continue;
		}
		if (!Check(entrySchema, entry)) throw new Error("Invalid stored session entry");
		if (seen.has(entry.id)) throw new Error(`Duplicate session entry id: ${entry.id}`);
		if (entry.parentId !== null && !seen.has(entry.parentId))
			throw new Error(`Missing or cyclic session parent: ${entry.parentId}`);
		seen.add(entry.id);
	}
	if (header.fork !== undefined) {
		// Header provenance is also stored input, independent of the source file's lifetime.
		const forkSchema = Type.Object({
			sessionId: Type.String({ minLength: 1 }),
			leafId: pointer,
			inheritedLeafId: pointer,
		});
		if (
			!Check(forkSchema, header.fork) ||
			(header.fork.inheritedLeafId !== null && !seen.has(header.fork.inheritedLeafId))
		)
			throw new Error("Invalid session fork origin");
	}
}
