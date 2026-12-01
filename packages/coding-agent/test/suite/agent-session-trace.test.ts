import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { describe, expect, it } from "vitest";
import { SessionManager } from "../../src/core/session-manager.ts";
import { buildTurnTraces } from "../../src/core/turn-trace.ts";
import { createHarness } from "./harness.ts";

describe("automatic traces in the native Agent loop", () => {
	it("saves two turns, tool dispatch and model output with the faux provider", async () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-live-trace-")),
			manager = SessionManager.create(dir, dir);
		const harness = await createHarness({
			sessionManager: manager,
			extensionFactories: [
				(pi) => {
					pi.registerTool({
						name: "echo",
						label: "Echo",
						description: "Echo",
						parameters: { type: "object", properties: {} },
						execute: async () => ({ content: [{ type: "text", text: "echo result" }], details: {} }),
					});
				},
			],
		});
		try {
			harness.setResponses([
				fauxAssistantMessage([fauxToolCall("echo", {}, { id: "echo-1" })]),
				fauxAssistantMessage("finished first"),
				fauxAssistantMessage("finished second"),
			]);
			await harness.session.prompt("run echo");
			await harness.session.prompt("say hello");
			const traces = buildTurnTraces(manager);
			expect(traces).toHaveLength(2);
			expect(traces[0].stepCount).toBe(2);
			expect(traces[0].tools).toMatchObject([{ callId: "echo-1", status: "ok" }]);
			expect(traces[0].events.some((e) => e.preview === "run echo")).toBe(true);
			expect(traces[0].events.some((e) => e.preview === "echo result")).toBe(true);
			expect(traces[1].events.some((e) => e.preview === "finished second")).toBe(true);
			const traceDir = `${manager.getSessionFile()}.traces`;
			const saved = readdirSync(traceDir)
				.filter((f) => f.endsWith(".json"))
				.map((f) => JSON.parse(readFileSync(join(traceDir, f), "utf8")));
			expect(saved.map((t) => t.status)).toEqual(["completed", "completed"]);
		} finally {
			harness.cleanup();
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
