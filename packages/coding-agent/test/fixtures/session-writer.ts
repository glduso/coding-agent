/** Hold a real kernel write lease until the parent releases or kills this process. */
import { SessionManager } from "../../src/core/session-manager.ts";

const manager = SessionManager.open(process.argv[2]);
manager.prepareForWrite();
process.on("message", () => {
	manager.close();
	process.exit(0);
});
process.send?.({ owned: true });
