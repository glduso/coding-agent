/** Stop after a durable plan and a file effect, before recording the native tool result. */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { SessionExecution } from "../../src/core/session-execution.ts";
import { SessionManager } from "../../src/core/session-manager.ts";
import { TaskPlanController } from "../../src/core/task-plan.ts";

const cwd = process.argv[2];
const manager = SessionManager.create(cwd, cwd);
const task = new TaskPlanController(manager);
task.create("fix interrupted bug");
task.submit({ title: "Fix bug", items: [{ title: "Fix file", doneWhen: "File is fixed and verification passes" }] });
task.approve(1);
task.startItem(0);
const execution = new SessionExecution(manager);
execution.startTurn();
execution.startStep();
manager.appendMessage({ role: "user", content: "execute", timestamp: 1 });
const path = join(cwd, "effect.txt");
const messageId = manager.appendMessage(
	fauxAssistantMessage([fauxToolCall("write", { path, content: "fixed" }, { id: "interrupted-write" })]),
);
execution.observeMessage(manager.getEntry(messageId)!);
execution.beforeTool("interrupted-write");
task.fileIntent({
	id: "interrupted-file",
	callId: "interrupted-write",
	path,
	before: null,
	expected: createHash("sha256").update("fixed").digest("hex"),
});
writeFileSync(path, "fixed");
process.on("message", () => {});
process.send?.({ file: manager.getSessionFile(), path });
