/** Project-scoped entity/observation memory adapted from MCP Reference Memory's KnowledgeGraphManager. */
import { createHash, randomUUID } from "node:crypto";
import {
	closeSync,
	existsSync,
	fsyncSync,
	openSync,
	readFileSync,
	realpathSync,
	renameSync,
	statSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import { getAgentDir } from "../config.ts";
import { getPathComparisonKey, isPathWithin, pathsEqual, resolvePath } from "../utils/paths.ts";
import { acquireSessionLease, publishSessionFileWindows } from "./session-lease.ts";
import { sliceHead } from "./tools/truncate.ts";

// Entity/observation and substring-search semantics: modelcontextprotocol/servers
// @6dd0a683e198783e30feabf7abaf42f925bd18b1, src/memory/index.ts (modified).
// Copyright (c) 2024-2025 Model Context Protocol a Series of LF Projects, LLC.
// License notices: docs/licenses/mcp-reference-memory.txt.
// Durable publication follows the existing Harness-adapted SessionJournal.publish implementation (MIT).
const nameSchema = Type.String({ minLength: 1, maxLength: 160 });
const entitySchema = Type.Object(
	{
		name: nameSchema,
		entityType: Type.String({ minLength: 1, maxLength: 80 }),
		observations: Type.Array(Type.String({ minLength: 1, maxLength: 2000 }), { minItems: 1, maxItems: 8 }),
	},
	{ additionalProperties: false },
);
const entrySchema = Type.Object(
	{
		...entitySchema.properties,
		updatedAt: Type.String({ format: "date-time" }),
		sourceSessionId: Type.String({ minLength: 1 }),
	},
	{ additionalProperties: false },
);
const headerSchema = Type.Object(
	{ type: Type.Literal("project_memory"), version: Type.Literal(1), project: Type.String() },
	{ additionalProperties: false },
);
export const memoryWriteSchema = Type.Union([
	Type.Object(
		{
			action: Type.Literal("upsert"),
			...entitySchema.properties,
			expectedRevision: Type.Union([Type.String({ pattern: "^[a-f0-9]{64}$" }), Type.Null()]),
		},
		{ additionalProperties: false },
	),
	Type.Object(
		{
			action: Type.Literal("delete"),
			name: nameSchema,
			expectedRevision: Type.Union([Type.String({ pattern: "^[a-f0-9]{64}$" }), Type.Null()]),
		},
		{ additionalProperties: false },
	),
]);
export type MemoryEntry = Static<typeof entrySchema>;
export type MemoryWrite = Static<typeof memoryWriteSchema>;
export interface MemorySnapshot {
	revision: string | null;
	entries: MemoryEntry[];
}
const MAX_BYTES = 512 * 1024;
const MAX_ENTRIES = 128;

/** Share confirmed facts across sessions of one explicit directory, without merging Git roots. */
export class ProjectMemory {
	readonly project: string;
	readonly file: string;
	private readonly root: string;
	constructor(project: string, memoryDir = join(getAgentDir(), "memory")) {
		this.project = resolvePath(project);
		this.root = resolvePath(memoryDir);
		const key = createHash("sha256").update(getPathComparisonKey(this.project)).digest("hex");
		this.file = join(this.root, `${key}.jsonl`);
	}

	/** Read without creating storage; invalid or foreign-project records never become empty memory. */
	read(): MemorySnapshot {
		if (!existsSync(this.file)) return { revision: null, entries: [] };
		this.assertPath();
		if (statSync(this.file).size > MAX_BYTES) throw new Error("Project memory exceeds 512 KiB");
		const text = readFileSync(this.file, "utf8");
		const lines = text.split("\n").filter((line) => line.trim());
		const header: unknown = JSON.parse(lines.shift() ?? "null");
		if (!Check(headerSchema, header) || !pathsEqual(header.project, this.project))
			throw new Error("Invalid or foreign project memory header");
		const names = new Set<string>();
		const entries = lines.map((line): MemoryEntry => {
			const record: unknown = JSON.parse(line);
			// Stored JSONL is the trust boundary; only entity records from this format are accepted.
			if (!record || typeof record !== "object" || !("type" in record) || record.type !== "entity")
				throw new Error("Invalid project memory record");
			const { type: _type, ...entry } = record;
			if (!Check(entrySchema, entry) || names.has(entry.name)) throw new Error("Invalid or duplicate memory entity");
			names.add(entry.name);
			return entry;
		});
		if (entries.length > MAX_ENTRIES) throw new Error("Project memory exceeds 128 entries");
		return { revision: createHash("sha256").update(text).digest("hex"), entries };
	}

	/** Reference-server substring matching; return bounded excerpts, with exact bodies available by name. */
	search(query: string, limit = 10) {
		const snapshot = this.read();
		const needle = query.toLowerCase();
		const matches = snapshot.entries.filter(
			(entry) =>
				entry.name.toLowerCase().includes(needle) ||
				entry.entityType.toLowerCase().includes(needle) ||
				entry.observations.some((text) => text.toLowerCase().includes(needle)),
		);
		matches.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
		return {
			project: this.project,
			revision: snapshot.revision,
			total: matches.length,
			entries: matches.slice(0, Math.max(1, Math.min(limit, 20))).map((entry) => ({
				name: entry.name,
				entityType: entry.entityType,
				excerpt: sliceHead(entry.observations.join("\n"), 600),
				updatedAt: entry.updatedAt,
			})),
		};
	}

	/** Recheck revision under the existing kernel lease, then atomically publish a complete replacement. */
	write(input: MemoryWrite, sourceSessionId: string): MemorySnapshot {
		// Value bounds are domain constraints; TypeScript does not encode schema lengths or revisions.
		if (!Check(memoryWriteSchema, input)) throw new Error("Invalid memory update");
		if (!sourceSessionId) throw new Error("Memory update requires an owning session");
		if (existsSync(this.file)) this.assertPath();
		const lease = acquireSessionLease(this.file);
		const staging = join(dirname(this.file), `.pi-memory-${randomUUID()}.tmp`);
		try {
			this.assertPath();
			const snapshot = this.read();
			if (snapshot.revision !== input.expectedRevision)
				throw new Error("Memory changed; read it again before proposing an update");
			let entries = snapshot.entries;
			if (input.action === "delete") {
				if (!entries.some((entry) => entry.name === input.name)) throw new Error("Memory entity not found");
				entries = entries.filter((entry) => entry.name !== input.name);
			} else {
				const entry: MemoryEntry = {
					name: input.name,
					entityType: input.entityType,
					observations: [...new Set(input.observations)],
					updatedAt: new Date().toISOString(),
					sourceSessionId,
				};
				entries = [...entries.filter((existing) => existing.name !== input.name), entry];
			}
			if (entries.length > MAX_ENTRIES)
				throw new Error("Project memory exceeds 128 entries; remove outdated entries first");
			const text = `${[
				JSON.stringify({ type: "project_memory", version: 1, project: this.project }),
				...entries.map((entry) => JSON.stringify({ type: "entity", ...entry })),
			].join("\n")}\n`;
			if (Buffer.byteLength(text) > MAX_BYTES)
				throw new Error("Project memory exceeds 512 KiB; remove outdated entries first");
			const fd = openSync(staging, "wx", 0o600);
			try {
				writeFileSync(fd, text);
				fsyncSync(fd);
			} finally {
				closeSync(fd);
			}
			if (process.platform === "win32") publishSessionFileWindows(staging, lease.path, existsSync(lease.path));
			else {
				renameSync(staging, lease.path);
				const directory = openSync(dirname(lease.path), "r");
				try {
					fsyncSync(directory);
				} finally {
					closeSync(directory);
				}
			}
			return { revision: createHash("sha256").update(text).digest("hex"), entries };
		} finally {
			try {
				if (existsSync(staging)) unlinkSync(staging);
			} finally {
				lease.release();
			}
		}
	}

	private assertPath(): void {
		if (existsSync(this.file) && !isPathWithin(realpathSync(this.root), realpathSync(this.file)))
			throw new Error("Memory file resolves outside its storage directory");
	}
}
