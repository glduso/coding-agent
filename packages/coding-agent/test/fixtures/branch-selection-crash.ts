import { SessionManager } from "../../src/core/session-manager.ts";

const manager = SessionManager.create(process.argv[2], process.argv[2]);
const selected = manager.appendMessage({ role: "user", content: "selected", timestamp: 1 });
manager.appendMessage({ role: "user", content: "other branch", timestamp: 2 });
manager.branch(selected);
process.send?.({ file: manager.getSessionFile(), selected });
setInterval(() => {}, 1000);
