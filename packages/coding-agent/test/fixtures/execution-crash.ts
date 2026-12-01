/** Commit an intent, perform a side effect, and wait to be killed before recording the result. */
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { SessionExecution } from "../../src/core/session-execution.ts";
import { SessionManager } from "../../src/core/session-manager.ts";

const directory = process.argv[2];
const manager = SessionManager.create(directory, directory);
const execution = new SessionExecution(manager);
execution.startTurn();
execution.startStep();
manager.appendMessage({ role: "user", content: "write once", timestamp: 1 });
const entryId = manager.appendMessage(fauxAssistantMessage([fauxToolCall("append", {}, { id: "side-effect" })]));
execution.observeMessage(manager.getEntry(entryId)!);
execution.beforeTool("side-effect");
appendFileSync(join(directory, "effect.txt"), "once\n");
process.on("message", () => {});
process.send?.({ file: manager.getSessionFile() });
