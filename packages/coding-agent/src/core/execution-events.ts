/** Shared durable execution event vocabulary and file-boundary validation. */
export const EXECUTION_EVENT = "harness.execution.v1";

/** A Harness step is one model response and its tools, not a plan item. */
export type ExecutionEvent =
	| { type: "turn/start"; turn: number }
	| { type: "turn/end"; turn: number; reason: "completed" | "aborted" | "error" | "interrupted" | "forked" }
	| { type: "step/start"; turn: number; step: number }
	| { type: "step/end"; turn: number; step: number }
	| { type: "tool/call"; turn: number; step: number; callId: string };

export function parseExecutionEvent(value: unknown): ExecutionEvent {
	// Session custom data is an unvalidated file/extension trust boundary.
	if (!value || typeof value !== "object" || !("type" in value) || !("turn" in value)) {
		throw new Error("Invalid execution event");
	}
	if (!Number.isSafeInteger(value.turn) || (value.turn as number) < 0) throw new Error("Invalid execution turn");
	switch (value.type) {
		case "turn/start":
			break;
		case "turn/end":
			if (
				!("reason" in value) ||
				typeof value.reason !== "string" ||
				!["completed", "aborted", "error", "interrupted", "forked"].includes(value.reason)
			) {
				throw new Error("Invalid execution end reason");
			}
			break;
		case "step/start":
		case "step/end":
		case "tool/call":
			if (!("step" in value) || !Number.isSafeInteger(value.step) || (value.step as number) < 0) {
				throw new Error("Invalid execution step");
			}
			if (value.type === "tool/call" && (!("callId" in value) || typeof value.callId !== "string")) {
				throw new Error("Invalid execution tool call");
			}
			break;
		default:
			throw new Error("Unknown execution event type");
	}
	// The wire fields of this closed vocabulary have been checked above.
	return value as ExecutionEvent;
}
