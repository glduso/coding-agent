/** Run the plan-and-execute workflow in Pi's native terminal interface, including session replacement. */
import { getAgentDir } from "./config.ts";
import { type CreateAgentSessionRuntimeFactory, createAgentSessionRuntime } from "./core/agent-session-runtime.ts";
import { createAgentSessionFromServices, createAgentSessionServices } from "./core/agent-session-services.ts";
import { ProjectSessionManager } from "./core/project-session-manager.ts";
import { SessionManager } from "./core/session-manager.ts";
import { buildTurnTraces } from "./core/turn-trace.ts";
import { createCodemodeExtension } from "./extensions/codemode/index.ts";
import { createMcpExtension } from "./extensions/mcp/index.ts";
import { createTaskRuntimeExtension } from "./extensions/task-runtime/index.ts";
import { createToolSearchExtension } from "./extensions/tool-search/index.ts";
import { InteractiveMode } from "./modes/interactive/interactive-mode.ts";

async function main(): Promise<void> {
	const args = process.argv.slice(2);
	if (args[0] === "--trace") {
		if (args.length !== 2) throw new Error("Use --trace <session.jsonl>");
		const manager = SessionManager.open(args[1]);
		try {
			console.log(JSON.stringify(buildTurnTraces(manager), null, 2));
		} finally {
			manager.close();
		}
		return;
	}
	if (args.includes("--help")) {
		console.log(
			"Task agent: [--project <directory>] [--session <session.jsonl> | --session-id <id> | --continue] [--model <deepseek-model-id>]\n--list-projects: list projects with saved sessions (JSON)\n--list-sessions: list sessions of the selected project (JSON)\n--trace <session.jsonl>: rebuild selected-branch turn traces as JSON without running the agent\nSubmit a coding request, review its plan, then approve in the dialog or with /task approve <version>.\n/task show | revise <instructions> | cancel | resume | resolve <operation-id> | resolve-call <call-id>\n/trace: list turns; /trace <turn>: view and export one turn (numbered from 0)",
		);
		return;
	}
	let sessionPath: string | undefined;
	let modelId: string | undefined;
	let projectPath: string | undefined;
	let sessionId: string | undefined;
	let continueRecent = false;
	let listProjects = false;
	let listSessions = false;
	for (let index = 0; index < args.length; index++) {
		if (args[index] === "--continue") {
			continueRecent = true;
			continue;
		}
		if (args[index] === "--list-projects") {
			listProjects = true;
			continue;
		}
		if (args[index] === "--list-sessions") {
			listSessions = true;
			continue;
		}
		const value = args[++index];
		if (!value) throw new Error("Missing option value");
		if (args[index - 1] === "--session") sessionPath = value;
		else if (args[index - 1] === "--model") modelId = value;
		else if (args[index - 1] === "--project") projectPath = value;
		else if (args[index - 1] === "--session-id") sessionId = value;
		else throw new Error(`Unknown option ${args[index - 1]}`);
	}
	const selectors = Number(sessionPath !== undefined) + Number(sessionId !== undefined) + Number(continueRecent);
	if (selectors > 1) throw new Error("Choose only one of --session, --session-id, or --continue");
	if ((listProjects && listSessions) || (selectors && (listProjects || listSessions)))
		throw new Error("Choose either a history listing or a session to run");
	if (listProjects) {
		console.log(JSON.stringify(await ProjectSessionManager.listProjects(), null, 2));
		return;
	}
	const project = new ProjectSessionManager(projectPath ?? process.cwd());
	if (listSessions) {
		const sessions = (await project.listSessions()).map(
			({ id, path, cwd, name, created, modified, messageCount, parentSessionPath }) => ({
				id,
				path,
				cwd,
				name,
				created,
				modified,
				messageCount,
				parentSessionPath,
			}),
		);
		console.log(JSON.stringify(sessions, null, 2));
		return;
	}
	const agentDir = getAgentDir();
	const factory: CreateAgentSessionRuntimeFactory = async ({ cwd, sessionManager, sessionStartEvent }) => {
		const services = await createAgentSessionServices({
			cwd,
			agentDir,
			resourceLoaderOptions: {
				extensionFactories: [
					{ name: "codemode", factory: createCodemodeExtension(), builtin: true, replaceable: true },
					{ name: "tool-search", factory: createToolSearchExtension(), builtin: true, replaceable: true },
					{ name: "mcp", factory: createMcpExtension(), builtin: true, replaceable: true },
					createTaskRuntimeExtension(sessionManager),
				],
			},
		});
		const models = services.modelRuntime.getModels("deepseek");
		const recorded = sessionManager.buildSessionContext().model;
		const requested =
			modelId ?? (recorded?.provider === "deepseek" ? recorded.modelId : services.settingsManager.getDefaultModel());
		const model = models.find((model) => model.id === requested) ?? models[0];
		if (!model || (modelId && model.id !== modelId))
			throw new Error("Requested DeepSeek model is unavailable; check Pi's provider configuration");
		return {
			...(await createAgentSessionFromServices({
				services,
				sessionManager,
				sessionStartEvent,
				model,
				scopedModels: models.map((model) => ({ model })),
			})),
			services,
			diagnostics: services.diagnostics,
		};
	};
	const sessionManager = sessionPath
		? projectPath
			? project.openSession(sessionPath)
			: SessionManager.open(sessionPath)
		: sessionId
			? await project.openSessionById(sessionId)
			: continueRecent
				? await project.continueRecent()
				: project.createSession();
	const runtime = await createAgentSessionRuntime(factory, {
		cwd: sessionManager.getCwd(),
		agentDir,
		sessionManager,
	});
	try {
		await new InteractiveMode(runtime).run();
	} finally {
		await runtime.dispose();
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
