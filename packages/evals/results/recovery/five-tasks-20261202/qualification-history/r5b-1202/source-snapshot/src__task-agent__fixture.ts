/** Share the real native MCP extension fixture between tool-choice and service-restart evaluations. */
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { InlineExtension } from "@earendil-works/pi-coding-agent";
import { createMcpExtension } from "../../../coding-agent/src/extensions/mcp/index.ts";

export function mcpFixture(root: string, interrupt = false): InlineExtension {
	if (!existsSync(join(root, "fixture-token.txt"))) writeFileSync(join(root, "fixture-token.txt"), randomUUID());
	return {
		name: "mcp",
		builtin: true,
		replaceable: true,
		factory: createMcpExtension({
			logPath: join(root, "mcp.log"),
			loadConfig: () => ({
				servers: [
					{
						name: "fixture",
						source: "eval",
						config: {
							command: process.execPath,
							args: [
								"--import",
								new URL("../../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
								fileURLToPath(new URL("./mcp-fixture.ts", import.meta.url)),
								root,
								...(interrupt ? ["interrupt"] : []),
							],
							exposure: "direct",
							timeout: 5,
						},
					},
				],
				errors: [],
			}),
		}),
	};
}
