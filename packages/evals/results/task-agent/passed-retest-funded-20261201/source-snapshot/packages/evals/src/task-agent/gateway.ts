/** Forward real DeepSeek traffic and deliberately sever one active-task SSE response. Never logs headers or keys. */
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

export async function startFaultGateway(root: string, shouldInterrupt: () => boolean, checkpoint: () => unknown) {
	let interrupted = false;
	const server = createServer(async (req, res) => {
		if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
			res.writeHead(404).end();
			return;
		}
		try {
			const buffers: Buffer[] = [];
			for await (const chunk of req) buffers.push(Buffer.from(chunk));
			const body = Buffer.concat(buffers);
			const controller = new AbortController();
			const upstream = await fetch("https://api.deepseek.com/chat/completions", {
				method: "POST",
				headers: { "content-type": "application/json", authorization: req.headers.authorization ?? "" },
				body,
				signal: controller.signal,
			});
			res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
			const cut = !interrupted && upstream.ok && shouldInterrupt();
			const reader = upstream.body?.getReader();
			if (!reader) {
				res.end();
				return;
			}
			while (true) {
				const chunk = await reader.read();
				if (chunk.done) break;
				res.write(chunk.value);
				if (cut) {
					interrupted = true;
					writeFileSync(
						join(root, "api-fault.json"),
						JSON.stringify({
							injected: true,
							at: Date.now(),
							point: "SSE response after first upstream bytes",
							task: checkpoint(),
						}),
					);
					res.destroy();
					controller.abort();
					await reader.cancel().catch(() => {});
					return;
				}
			}
			res.end();
		} catch {
			if (!res.headersSent) res.writeHead(502);
			res.end("Evaluation gateway request interrupted");
		}
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	const address = server.address();
	if (!address || typeof address === "string") throw new Error("Gateway did not bind TCP");
	return {
		url: `http://127.0.0.1:${address.port}`,
		wasInterrupted: () => interrupted,
		close: async () => {
			server.closeAllConnections();
			await new Promise<void>((done, reject) => server.close((error) => (error ? reject(error) : done())));
		},
	};
}
