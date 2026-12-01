/** Stay alive after a nested external effect so the parent can kill us before settlement. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "typebox";
import { SessionManager } from "../../src/core/session-manager.ts";
import { createSyntheticSourceInfo } from "../../src/core/source-info.ts";
import { ToolExecutor } from "../../src/core/tool-executor.ts";
import { createToolDefinitionFromAgentTool } from "../../src/core/tools/tool-definition-wrapper.ts";

const cwd = process.argv[2];
process.on("message", () => {});
const manager = SessionManager.create(cwd, cwd);
const executor = new ToolExecutor({
	manager,
	hasPolicy: () => true,
	authorize: async () => ({ effect: "unknown" }),
	isCurrent: () => true,
	beforeDispatch: () => {},
});
const child: AgentTool = {
	name: "remote",
	label: "remote",
	description: "remote",
	parameters: Type.Object({}),
	execute: async () => {
		writeFileSync(join(cwd, "effect.txt"), "once");
		process.send?.({ file: manager.getSessionFile() });
		return new Promise(() => {});
	},
};
const nested = executor.wrap(child, {
	definition: createToolDefinitionFromAgentTool(child),
	sourceInfo: createSyntheticSourceInfo("<fixture:remote>", { source: "fixture" }),
});
const parent: AgentTool = {
	name: "bridge",
	label: "bridge",
	description: "bridge",
	parameters: Type.Object({}),
	execute: () => nested.execute("root/1", {}),
};
const wrapped = executor.wrap(parent, {
	definition: createToolDefinitionFromAgentTool(parent),
	sourceInfo: createSyntheticSourceInfo("<fixture:bridge>", { source: "fixture" }),
});
await wrapped.execute("root", {});
