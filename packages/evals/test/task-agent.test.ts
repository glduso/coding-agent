import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { McpClient, StdioTransport } from "../../mcp/src/index.ts";
import statements from "../fixtures/task-agent/full-statements.json" with { type: "json" };
import { codingCases } from "../src/task-agent/cases.ts";
import { cppHarness, leetcodeStarter } from "../src/task-agent/cpp.ts";
import { startFaultGateway } from "../src/task-agent/gateway.ts";
import { executionEnvironment, gradeSolution, seedPublicTests } from "../src/task-agent/judge.ts";
import { writeTaskReport } from "../src/task-agent/report.ts";
import { fullStatementTask } from "../src/task-agent/statements.ts";

describe("Task Agent evaluation cohort and independent judge", () => {
	const roots: string[] = [];
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
		for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
	});
	function workspace() {
		const root = mkdtempSync(join(tmpdir(), "pi-task-eval-"));
		roots.push(root);
		const cwd = join(root, "workspace");
		mkdirSync(cwd);
		return { root, cwd };
	}
	it("freezes 30 Medium and 10 Hard official Hot100 identifiers", () => {
		expect(codingCases).toHaveLength(40);
		expect(new Set(codingCases.map((x) => x.id)).size).toBe(40);
		expect(codingCases.filter((x) => x.difficulty === "MEDIUM")).toHaveLength(30);
		expect(codingCases.filter((x) => x.difficulty === "HARD")).toHaveLength(10);
		expect(
			codingCases.every((x) => x.examples.length >= 4 && x.url.startsWith("https://leetcode.cn/problems/")),
		).toBe(true);
	});
	it("grades saved code rather than self-reported completion, including private cases", () => {
		const { root, cwd } = workspace();
		const problem = codingCases.find((x) => x.id === 128)!;
		seedPublicTests(cwd, problem);
		const text = readFileSync(join(cwd, "public-tests.mjs"), "utf8");
		expect(text).not.toContain('"nums":[-2,-1,0,2]');
		writeFileSync(
			join(cwd, "solution.ts"),
			"export function solve(input: {nums:number[]}): number {const values=new Set(input.nums);let best=0;for(const n of values){if(values.has(n-1))continue;let k=n;while(values.has(k))k++;best=Math.max(best,k-n);}return best;}\n",
		);
		expect(gradeSolution(cwd, root, problem)).toMatchObject({
			passed: problem.examples.length,
			total: problem.examples.length,
		});
		writeFileSync(join(cwd, "solution.ts"), "export function solve(){return 3;}\n");
		expect(gradeSolution(cwd, root, problem).passed).toBeLessThan(problem.examples.length);
	});
	it("includes every frozen official statement and template verbatim without dropping constraints", () => {
		expect(statements.problems).toHaveLength(40);
		for (const problem of codingCases) {
			const official = statements.problems.find((entry) => entry.id === problem.id)!;
			const task = fullStatementTask(problem);
			expect(task).toContain(official.html);
			expect(task).toContain(leetcodeStarter(problem.id));
			expect(task).toContain(official.sha256);
			expect(task).toContain("严格保留函数名");
			expect(task).not.toContain("官方模板仅作参考");
			expect(task).toContain("C++17");
			expect(cppHarness(problem, problem.examples.slice(0, 2), "solution.cpp")).toContain("#include");
			expect(official.html).toMatch(/提示|Constraints/);
		}
	});
	it.each([
		[
			49,
			"class Solution {public:vector<vector<string>> groupAnagrams(vector<string>& strs){map<string,vector<string>> groups;for(auto word:strs){auto key=word;sort(key.begin(),key.end());groups[key].push_back(word);}vector<vector<string>> out;for(auto p:groups)out.push_back(p.second);return out;}};",
		],
		[
			23,
			"class Solution {public:ListNode* mergeKLists(vector<ListNode*>& lists){vector<int> values;for(auto n:lists)for(;n;n=n->next)values.push_back(n->val);sort(values.begin(),values.end());ListNode d;auto t=&d;for(int n:values){t->next=new ListNode(n);t=t->next;}return d.next;}};",
		],
		[
			128,
			"class Solution {public:int longestConsecutive(vector<int>& nums){unordered_set<int> s(nums.begin(),nums.end());int best=0;for(int n:s){if(s.count(n-1))continue;int k=n;while(s.count(k))k++;best=max(best,k-n);}return best;}};",
		],
		[
			189,
			"class Solution {public:void rotate(vector<int>& nums,int k){k%=nums.size();std::rotate(nums.begin(),nums.end()-k,nums.end());}};",
		],
		[
			2,
			"class Solution {public:ListNode* addTwoNumbers(ListNode* l1,ListNode* l2){ListNode d;auto t=&d;int c=0;while(l1||l2||c){int s=c+(l1?l1->val:0)+(l2?l2->val:0);t->next=new ListNode(s%10);t=t->next;c=s/10;l1=l1?l1->next:nullptr;l2=l2?l2->next:nullptr;}return d.next;}};",
		],
		[
			102,
			"class Solution {public:vector<vector<int>> levelOrder(TreeNode* root){if(!root)return {};vector<TreeNode*> q{root};vector<vector<int>> out;while(!q.empty()){vector<int> row;vector<TreeNode*> next;for(auto n:q){row.push_back(n->val);if(n->left)next.push_back(n->left);if(n->right)next.push_back(n->right);}out.push_back(row);q=next;}return out;}};",
		],
		[
			105,
			"class Solution {TreeNode* build(vector<int> p,vector<int> a){if(p.empty())return nullptr;int i=find(a.begin(),a.end(),p[0])-a.begin();return new TreeNode(p[0],build(vector<int>(p.begin()+1,p.begin()+i+1),vector<int>(a.begin(),a.begin()+i)),build(vector<int>(p.begin()+i+1,p.end()),vector<int>(a.begin()+i+1,a.end())));}public:TreeNode* buildTree(vector<int>& preorder,vector<int>& inorder){return build(preorder,inorder);}};",
		],
		[
			295,
			"class MedianFinder {vector<int> v;public:MedianFinder(){}void addNum(int n){v.push_back(n);sort(v.begin(),v.end());}double findMedian(){int n=v.size();return n%2?v[n/2]:(v[n/2-1]+v[n/2])/2.0;}};",
		],
		[
			79,
			"class Solution {bool dfs(vector<vector<char>>& b,string& w,int r,int c,int i){if(i==w.size())return true;if(r<0||c<0||r==b.size()||c==b[0].size()||b[r][c]!=w[i])return false;char x=b[r][c];b[r][c]=0;bool ok=dfs(b,w,r+1,c,i+1)||dfs(b,w,r-1,c,i+1)||dfs(b,w,r,c+1,i+1)||dfs(b,w,r,c-1,i+1);b[r][c]=x;return ok;}public:bool exist(vector<vector<char>>& board,string word){for(int r=0;r<board.size();r++)for(int c=0;c<board[0].size();c++)if(dfs(board,word,r,c,0))return true;return false;}};",
		],
	] as const)(
		"compiles official C++ entry %s and grades native results",
		(id, source) => {
			const { root, cwd } = workspace();
			const problem = codingCases.find((entry) => entry.id === id)!;
			writeFileSync(join(cwd, "solution.cpp"), source);
			seedPublicTests(cwd, problem, "cpp");
			expect(gradeSolution(cwd, root, problem, "cpp")).toMatchObject({
				passed: problem.examples.length,
				failures: [],
			});
		},
		90000,
	);
	it.each([
		[295, "class MedianFinder {public:void addNum(int n){}int findMedian(){return 0;}};"],
		[128, "export function solve(){return 3;}"],
		[189, "class Solution {public:void rotate(vector<int> nums,int k){}};"],
		[2, "class Solution {public:vector<int> addTwoNumbers(vector<int> a,vector<int> b){return {};}};"],
	] as const)(
		"rejects incompatible C++ entry %s",
		(id, source) => {
			const { root, cwd } = workspace();
			const problem = codingCases.find((entry) => entry.id === id)!;
			writeFileSync(join(cwd, "solution.cpp"), source);
			expect(gradeSolution(cwd, root, problem, "cpp").passed).toBeLessThan(problem.examples.length);
		},
		90000,
	);
	it("allows equivalent unordered groups while preserving duplicates", () => {
		const { root, cwd } = workspace();
		const problem = codingCases[0];
		writeFileSync(
			join(cwd, "solution.ts"),
			"export function solve(input:{strs:string[]}):string[][]{const groups=new Map<string,string[]>();for(const word of input.strs){const key=[...word].sort().join('');groups.set(key,[...(groups.get(key)??[]),word]);}return [...groups.values()].reverse();}\n",
		);
		expect(gradeSolution(cwd, root, problem).passed).toBe(problem.examples.length);
	});
	it("does not pass provider credentials to generated programs", () => {
		vi.stubEnv("DEEPSEEK_API_KEY", "test-secret");
		vi.stubEnv("OPENAI_API_KEY", "test-secret");
		expect(executionEnvironment().DEEPSEEK_API_KEY).toBeUndefined();
		expect(executionEnvironment().OPENAI_API_KEY).toBeUndefined();
	});
	it("keeps missing and failed planned runs in report denominators", () => {
		const { root } = workspace();
		const first = join(root, "coding-49");
		mkdirSync(first);
		writeFileSync(
			join(root, "protocol.json"),
			JSON.stringify({
				modelId: "fixture",
				createdAt: "fixture",
				jobs: [
					{ id: "coding-49", kind: "coding", root: first },
					{ id: "coding-128", kind: "coding", root: join(root, "missing") },
				],
			}),
		);
		writeFileSync(
			join(first, "result.json"),
			JSON.stringify({ id: "coding-49", kind: "coding", passed: false, codePassed: true, taskPhase: "executing" }),
		);
		const report = writeTaskReport(root);
		expect(report.coding).toEqual({ planned: 2, functionalPassed: 1, taskCompleted: 0 });
		expect(report.observations[1].infrastructureError).toBe(true);
	});
	it("does not count an untriggered fault as preserved recovery state", () => {
		const { root } = workspace();
		const jobs = [1, 2].map((n) => ({ id: `agent-crash-${n}`, kind: "agent-crash", root: join(root, `run-${n}`) }));
		writeFileSync(join(root, "protocol.json"), JSON.stringify({ modelId: "fixture", createdAt: "fixture", jobs }));
		for (const [index, job] of jobs.entries()) {
			mkdirSync(job.root);
			writeFileSync(
				join(job.root, "result.json"),
				JSON.stringify({
					...job,
					passed: false,
					faultInjected: index === 1,
					recoveryStatePreserved: true,
					noRepeatedWrite: true,
				}),
			);
		}
		expect(writeTaskReport(root).recovery[0]).toEqual({
			kind: "agent-crash",
			planned: 2,
			injected: 1,
			statePreserved: 1,
			noRepeatedWrite: 1,
			completed: 0,
		});
	});
	it("cuts exactly one gateway response without touching a real provider", async () => {
		const { root } = workspace();
		const originalFetch = globalThis.fetch;
		let upstream = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation((input, options) => {
			if (String(input) === "https://api.deepseek.com/chat/completions") {
				upstream++;
				return Promise.resolve(
					new Response("data: test\n\n", { headers: { "content-type": "text/event-stream" } }),
				);
			}
			return originalFetch(input, options);
		});
		const gateway = await startFaultGateway(
			root,
			() => true,
			() => ({ id: "same-task" }),
		);
		try {
			const first = await fetch(`${gateway.url}/chat/completions`, { method: "POST", body: "{}" })
				.then((r) => r.text())
				.catch(() => "interrupted");
			expect(first).toBe("interrupted");
			expect(JSON.parse(readFileSync(join(root, "api-fault.json"), "utf8")).task.id).toBe("same-task");
			expect(
				await fetch(`${gateway.url}/chat/completions`, { method: "POST", body: "{}" }).then((r) => r.text()),
			).toBe("data: test\n\n");
			expect(upstream).toBe(2);
		} finally {
			await gateway.close();
		}
	});
	it("restarts a real MCP fixture process after a request-time exit", async () => {
		const { root, cwd } = workspace();
		writeFileSync(join(root, "fixture-token.txt"), "fixture-token");
		const options = {
			command: process.execPath,
			args: [
				"--import",
				new URL("../../coding-agent/src/experimental/source-resolver.ts", import.meta.url).href,
				fileURLToPath(new URL("../src/task-agent/mcp-fixture.ts", import.meta.url)),
				root,
				"interrupt",
			],
			cwd,
			inheritEnv: false,
			env: { SystemRoot: process.env.SystemRoot ?? "C:\\Windows" },
		};
		const first = new McpClient({ name: "eval-test", version: "1" });
		try {
			await first.connect(new StdioTransport(options));
			await expect(first.callTool("lookup", { key: "token" })).rejects.toThrow();
		} finally {
			await first.close();
		}
		const next = new McpClient({ name: "eval-test", version: "1" });
		try {
			await next.connect(new StdioTransport(options));
			expect(await next.callTool("lookup", { key: "token" })).toMatchObject({
				content: [{ text: "fixture-token" }],
			});
		} finally {
			await next.close();
		}
		expect(
			new Set(
				readFileSync(join(root, "mcp-processes.jsonl"), "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line).pid),
			).size,
		).toBe(2);
	}, 15000);
});
