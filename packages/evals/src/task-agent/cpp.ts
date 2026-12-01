/** Official C++ templates, typed test inputs and a compiler driver outside submitted code. */
import { createHash } from "node:crypto";
import templates from "../../fixtures/task-agent/cpp-templates.json" with { type: "json" };
import type { CodingCase, Example, Value } from "./cases.ts";

export function leetcodeStarter(id: number): string {
	const template = templates.problems.find((entry) => entry.id === id);
	if (!template || createHash("sha256").update(template.code).digest("hex") !== template.sha256)
		throw new Error(`Missing or changed C++ template ${id}`);
	return template.code;
}

/** Generate calls using the official member-function type, including reference parameters. */
export function cppHarness(problem: CodingCase, examples: Example[], solutionPath: string): string {
	const signature = leetcodeStarter(problem.id)
		.split("class Solution")[1]
		?.match(/public:\s*([\w<>*]+)\s+(\w+)\(([^)]*)\)/);
	if (!signature && problem.id !== 295) throw new Error(`Unsupported C++ template ${problem.id}`);
	const params =
		signature?.[3].split(",").map((param) => {
			const match = param.trim().match(/^(.*?)\s+(\w+)$/);
			if (!match) throw new Error(`Unsupported C++ parameter ${param}`);
			return { type: match[1], name: match[2] };
		}) ?? [];
	const cases = examples.map((example) => {
		// Authored fixtures are JSON objects; the frozen signature determines field order and native types.
		const input = example.input as Record<string, Value>;
		if (problem.id === 295) {
			const operations = input.operations as Value[][];
			return `static_assert(is_same_v<decltype(&MedianFinder::addNum),void(MedianFinder::*)(int)>); static_assert(is_same_v<decltype(&MedianFinder::findMedian),double(MedianFinder::*)()>); MedianFinder instance; vector<double> values; ${operations.map((op) => (op[0] === "add" ? `instance.addNum(${op[1]});` : "values.push_back(instance.findMedian());")).join("\n")} emit(values);`;
		}
		const declarations = params
			.map(
				(param) =>
					`${param.type.replace(/&/g, "")} ${param.name} = ${cppValue(input[param.name], param.type.replace(/&/g, ""))};`,
			)
			.join("\n");
		const call = `(instance.*method)(${params.map((param) => param.name).join(",")})`;
		return `${declarations}\nSolution instance; using Expected = ${signature![1]} (Solution::*)(${params.map((param) => param.type).join(",")}); Expected method = &Solution::${signature![2]};\n${signature![1] === "void" ? `${call}; emit(${params[0].name});` : `emit(${call});`}`;
	});
	return `${CPP_PLATFORM}\n#include ${JSON.stringify(solutionPath.replace(/\\/g, "/"))}\nint main(){cout<<setprecision(17)<<"[";\n${cases.map((body, index) => `${index ? 'cout<<",";' : ""} try { ${body} } catch(const exception& e){cerr<<e.what();return 2;}`).join("\n")}\ncout<<"]";}`;
}

/** Public and private judges compile the saved solution and read native program output. */
export function cppJudgeLoader(problem: CodingCase, examples: Example[], solutionPath: string): string {
	return `
const buildDir=mkdtempSync(join(tmpdir(),'pi-cpp-'));
let outputs;
try {
 const sourcePath=join(buildDir,'judge.cpp'),binaryPath=join(buildDir,process.platform==='win32'?'judge.exe':'judge');
 writeFileSync(sourcePath,${JSON.stringify(cppHarness(problem, examples, solutionPath))});
 const compiled=spawnSync(${JSON.stringify(process.env.CXX || "g++")},['-std=c++17','-O2','-pipe',sourcePath,'-o',binaryPath],{encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
 if(compiled.error||compiled.status!==0)throw new Error('C++ compilation failed: '+(compiled.error?.message||compiled.stderr));
 const executed=spawnSync(binaryPath,[],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
 if(executed.error||executed.status!==0)throw new Error('C++ execution failed: '+(executed.error?.message||executed.stderr||executed.status));
 outputs=JSON.parse(executed.stdout);assert(Array.isArray(outputs)&&outputs.length===tests.length,'Invalid C++ test output');
} finally { rmSync(buildDir,{recursive:true,force:true}); }
let nextOutput=0;
function solve(){return outputs[nextOutput++];}
`;
}

/** Typed literals avoid adding a JSON parser to candidate submissions. */
function cppValue(value: Value, type: string): string {
	if (type === "ListNode*") return `toList(vector<int>${cppValue(value, "vector<int>")})`;
	if (type === "TreeNode*") return `toTree(vector<optional<int>>${cppValue(value, "vector<optional<int>>")})`;
	if (type.startsWith("vector<"))
		return `{${(value as Value[]).map((entry) => cppValue(entry, type.slice(7, -1))).join(",")}}`;
	if (type === "char") return `static_cast<char>(${(value as string).charCodeAt(0)})`;
	if (value === null) return "nullopt";
	return JSON.stringify(value);
}

const CPP_PLATFORM = `#include <bits/stdc++.h>
using namespace std;
struct ListNode {int val;ListNode* next;ListNode(int x=0,ListNode* n=nullptr):val(x),next(n){}};
struct TreeNode {int val;TreeNode* left;TreeNode* right;TreeNode(int x=0,TreeNode* l=nullptr,TreeNode* r=nullptr):val(x),left(l),right(r){}};
ListNode* toList(vector<int> values){ListNode dummy;auto tail=&dummy;for(int v:values){tail->next=new ListNode(v);tail=tail->next;}return dummy.next;}
TreeNode* toTree(vector<optional<int>> values){if(values.empty())return nullptr;auto root=new TreeNode(*values[0]);vector<TreeNode*> q{root};size_t i=1;for(size_t n=0;n<q.size()&&i<values.size();n++){for(auto side:{&q[n]->left,&q[n]->right}){if(i>=values.size())break;auto v=values[i++];if(v){*side=new TreeNode(*v);q.push_back(*side);}}}return root;}
void emit(const string& s){cout<<char(34);for(unsigned char c:s){if(c==34||c==92)cout<<char(92)<<c;else if(c<32)cout<<char(92)<<"u"<<hex<<setw(4)<<setfill('0')<<int(c)<<dec;else cout<<c;}cout<<char(34);}
void emit(bool value){cout<<(value?"true":"false");}
template<class T> void emit(const T& value){cout<<value;}
template<class T> void emit(const vector<T>& values){cout<<"[";for(size_t i=0;i<values.size();i++){if(i)cout<<",";emit(values[i]);}cout<<"]";}
void emit(ListNode* node){vector<int> values;unordered_set<ListNode*> seen;while(node){if(!seen.insert(node).second)throw runtime_error("Cyclic output list");values.push_back(node->val);node=node->next;}emit(values);}
void emit(TreeNode* root){vector<TreeNode*> q{root};vector<optional<int>> values;unordered_set<TreeNode*> seen;for(size_t i=0;i<q.size();i++){auto n=q[i];if(!n){values.push_back(nullopt);continue;}if(!seen.insert(n).second)throw runtime_error("Repeated tree node");values.push_back(n->val);q.push_back(n->left);q.push_back(n->right);}while(!values.empty()&&!values.back())values.pop_back();cout<<"[";for(size_t i=0;i<values.size();i++){if(i)cout<<",";if(values[i])cout<<*values[i];else cout<<"null";}cout<<"]";}
`;
