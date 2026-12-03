import { fauxAssistantMessage, fauxProvider, fauxToolCall, type JsonObject } from "@earendil-works/pi-ai";
import type { AgentSession } from "../src/core/agent-session.ts";

/** Exercise a session tool through a real turn with scripted, offline model responses. */
export async function executeSessionTool(session: AgentSession, name: string, args: JsonObject) {
	const faux = fauxProvider();
	faux.setResponses([
		fauxAssistantMessage(fauxToolCall(name, args), { stopReason: "toolUse" }),
		fauxAssistantMessage("done"),
	]);
	await session.modelRuntime.setRuntimeApiKey(session.model!.provider, "test-key");
	session.agent.streamFunction = faux.provider.streamSimple;
	const start = session.messages.length;
	await session.prompt("Exercise the requested tool.");
	const result = session.messages
		.slice(start)
		.find((message) => message.role === "toolResult" && message.toolName === name);
	if (!result || result.role !== "toolResult") throw new Error(`No result for ${name}`);
	if (result.isError) throw new Error(JSON.stringify(result.content));
	return result;
}
