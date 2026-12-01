/** Node's strict assertions grade the saved solution in a bounded child, independently of Agent claims. */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { CodingCase, Example } from "./cases.ts";
import { cppJudgeLoader } from "./cpp.ts";

export interface Grade {
	passed: number;
	total: number;
	failures: string[];
	timedOut: boolean;
}

/** Keep provider credentials out of solution/test subprocesses. */
export function executionEnvironment(): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const name of ["PATH", "Path", "SystemRoot", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE"])
		if (process.env[name]) env[name] = process.env[name];
	return env;
}

function judgeSource(workspace: string, examples: Example[], problem: CodingCase, entryMode: "json" | "cpp"): string {
	return `import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const tests=${JSON.stringify(examples)};
const mode=${JSON.stringify(problem.normalization)};
function compare(a,b) {
 if(Array.isArray(a)&&Array.isArray(b)){for(let i=0;i<Math.min(a.length,b.length);i++){const c=compare(a[i],b[i]);if(c)return c;}return a.length-b.length;}
 return typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));
}
function normalize(value){if(mode==='exact')return value;assert(Array.isArray(value));return value.map(v=>mode==='nested-sets'?(assert(Array.isArray(v)),[...v].sort(compare)):v).sort(compare);}
let passed=0;const failures=[];
try {
 ${entryMode === "cpp" ? cppJudgeLoader(problem, examples, join(workspace, "solution.cpp")) : `const {solve}=await import(${JSON.stringify(pathToFileURL(join(workspace, "solution.ts")).href)});`}
 assert.equal(typeof solve,'function','Export solve(input) from solution.ts');
 for(let i=0;i<tests.length;i++){try{const actual=await solve(structuredClone(tests[i].input));assert.deepEqual(normalize(actual),normalize(tests[i].expected));passed++;}catch(e){failures.push('case '+i+': '+String(e.message).slice(0,1000));}}
}catch(e){failures.push('load: '+String(e.message).slice(0,1000));}
console.log(JSON.stringify({passed,total:tests.length,failures,timedOut:false}));
process.exitCode=passed===tests.length?0:1;
`;
}

/** Only the two public examples are placed in the workspace. */
export function seedPublicTests(workspace: string, problem: CodingCase, entryMode: "json" | "cpp" = "json"): void {
	writeFileSync(
		join(workspace, "public-tests.mjs"),
		judgeSource(workspace, problem.examples.slice(0, 2), problem, entryMode),
	);
}

/** Acceptance cases and expected answers remain outside the model workspace. */
export function gradeSolution(
	workspace: string,
	privateDirectory: string,
	problem: CodingCase,
	entryMode: "json" | "cpp" = "json",
): Grade {
	const script = join(privateDirectory, "judge.mjs");
	writeFileSync(script, judgeSource(workspace, problem.examples, problem, entryMode));
	const run = spawnSync(process.execPath, [script], {
		cwd: workspace,
		env: executionEnvironment(),
		timeout: entryMode === "cpp" ? 90000 : 10000,
		maxBuffer: 1024 * 1024,
		encoding: "utf8",
	});
	if (run.error)
		return {
			passed: 0,
			total: problem.examples.length,
			failures: [run.error.message],
			timedOut: "code" in run.error && run.error.code === "ETIMEDOUT",
		};
	try {
		// Child stdout is an untrusted wire boundary; candidate logging can precede the final judge record.
		const record: unknown = JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "null");
		if (
			!record ||
			typeof record !== "object" ||
			!("passed" in record) ||
			!("total" in record) ||
			!("failures" in record) ||
			typeof record.passed !== "number" ||
			record.total !== problem.examples.length ||
			!Array.isArray(record.failures) ||
			!record.failures.every((entry) => typeof entry === "string") ||
			!Number.isInteger(record.passed) ||
			record.passed < 0 ||
			record.passed > record.total
		)
			throw new Error("Invalid judge result");
		return { passed: record.passed, total: record.total, failures: record.failures, timedOut: false };
	} catch {
		return {
			passed: 0,
			total: problem.examples.length,
			failures: [(run.stderr || "Judge emitted no valid result").slice(-2000)],
			timedOut: false,
		};
	}
}
