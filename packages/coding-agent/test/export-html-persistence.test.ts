import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exportSessionToHtml } from "../src/core/export-html/index.ts";
import { SessionManager } from "../src/core/session-manager.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";

describe("HTML export persistence boundary", () => {
	let directory: string;
	let manager: SessionManager;

	beforeEach(() => {
		initTheme("dark");
		directory = mkdtempSync(join(tmpdir(), "pi-export-persistence-"));
		manager = SessionManager.create(directory, directory);
	});

	afterEach(() => {
		manager.close();
		rmSync(directory, { recursive: true, force: true });
	});

	it("exports an accepted first prompt before the journal's background drain", async () => {
		manager.appendMessage({ role: "user", content: "buffered prompt", timestamp: 1 });
		const sessionFile = manager.getSessionFile()!;
		expect(existsSync(sessionFile)).toBe(false);

		const output = await exportSessionToHtml(manager, undefined, join(directory, "session.html"));

		expect(readFileSync(sessionFile, "utf8")).toContain("buffered prompt");
		const html = readFileSync(output, "utf8");
		const encoded = /<script id="session-data" type="application\/json">([^<]*)<\/script>/.exec(html)?.[1];
		expect(encoded).toBeDefined();
		expect(Buffer.from(encoded!, "base64").toString("utf8")).toContain("buffered prompt");
	});

	it("does not materialize setup-only sessions when export is rejected", async () => {
		manager.appendMessage({ role: "system", content: "setup instructions", timestamp: 1 });
		manager.appendModelChange("faux", "test");

		await expect(exportSessionToHtml(manager)).rejects.toThrow("Nothing to export yet");
		expect(existsSync(manager.getSessionFile()!)).toBe(false);
	});
});
