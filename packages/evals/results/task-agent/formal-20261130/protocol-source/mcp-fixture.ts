/** Real stdio MCP fixture: first lookup can exit without replying; Pi must start a fresh server on retry. */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { isJsonRpcRequest, LATEST_PROTOCOL_VERSION, parseJsonRpcMessage } from "../../../mcp/src/index.ts";

const root = process.argv[2];
const interrupt = process.argv[3] === "interrupt";
appendFileSync(join(root, "mcp-processes.jsonl"), `${JSON.stringify({ pid: process.pid, startedAt: Date.now() })}\n`);
const token = readFileSync(join(root, "fixture-token.txt"), "utf8");
const lines = createInterface({ input: process.stdin });
for await (const line of lines) {
	const request = parseJsonRpcMessage(JSON.parse(line));
	if (!isJsonRpcRequest(request)) continue;
	appendFileSync(
		join(root, "mcp-requests.jsonl"),
		`${JSON.stringify({ pid: process.pid, method: request.method, params: request.params })}\n`,
	);
	let result: unknown = {};
	switch (request.method) {
		case "initialize":
			result = {
				protocolVersion: LATEST_PROTOCOL_VERSION,
				capabilities: { tools: {}, resources: {} },
				serverInfo: { name: "task-eval", version: "1" },
			};
			break;
		case "tools/list":
			result = {
				tools: [
					{
						name: "lookup",
						description: "Read the current evaluation token; use key=token",
						inputSchema: {
							type: "object",
							properties: { key: { type: "string", enum: ["token"] } },
							required: ["key"],
						},
						annotations: { readOnlyHint: true },
					},
				],
			};
			break;
		case "tools/call":
			if (interrupt && !existsSync(join(root, "mcp-fault.json"))) {
				writeFileSync(
					join(root, "mcp-fault.json"),
					JSON.stringify({ injected: true, pid: process.pid, at: Date.now() }),
				);
				process.exit(17);
			}
			result = { content: [{ type: "text", text: token }] };
			break;
		case "resources/list":
			result = { resources: [{ uri: "eval://token", name: "token" }] };
			break;
		case "resources/templates/list":
			result = { resourceTemplates: [] };
			break;
		case "resources/read":
			result = { contents: [{ uri: "eval://token", text: token, mimeType: "text/plain" }] };
			break;
	}
	process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: request.id, result })}\n`);
}
