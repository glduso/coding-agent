import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const tests=[{"input":{"l1":[1,2],"l2":[9]},"expected":[0,3]},{"input":{"l1":[0],"l2":[0]},"expected":[0]},{"input":{"l1":[9,9,9],"l2":[1]},"expected":[0,0,0,1]},{"input":{"l1":[2],"l2":[3,4]},"expected":[5,4]},{"input":{"l1":[9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9],"l2":[1]},"expected":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1]}];
const mode="exact";
function compare(a,b) {
 if(Array.isArray(a)&&Array.isArray(b)){for(let i=0;i<Math.min(a.length,b.length);i++){const c=compare(a[i],b[i]);if(c)return c;}return a.length-b.length;}
 return typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));
}
function normalize(value){if(mode==='exact')return value;assert(Array.isArray(value));return value.map(v=>mode==='nested-sets'?(assert(Array.isArray(v)),[...v].sort(compare)):v).sort(compare);}
let passed=0;const failures=[];
try {
 
const buildDir=mkdtempSync(join(tmpdir(),'pi-cpp-'));
let outputs;
try {
 const sourcePath=join(buildDir,'judge.cpp'),binaryPath=join(buildDir,process.platform==='win32'?'judge.exe':'judge');
 writeFileSync(sourcePath,"#include <bits/stdc++.h>\nusing namespace std;\nstruct ListNode {int val;ListNode* next;ListNode(int x=0,ListNode* n=nullptr):val(x),next(n){}};\nstruct TreeNode {int val;TreeNode* left;TreeNode* right;TreeNode(int x=0,TreeNode* l=nullptr,TreeNode* r=nullptr):val(x),left(l),right(r){}};\nListNode* toList(vector<int> values){ListNode dummy;auto tail=&dummy;for(int v:values){tail->next=new ListNode(v);tail=tail->next;}return dummy.next;}\nTreeNode* toTree(vector<optional<int>> values){if(values.empty())return nullptr;auto root=new TreeNode(*values[0]);vector<TreeNode*> q{root};size_t i=1;for(size_t n=0;n<q.size()&&i<values.size();n++){for(auto side:{&q[n]->left,&q[n]->right}){if(i>=values.size())break;auto v=values[i++];if(v){*side=new TreeNode(*v);q.push_back(*side);}}}return root;}\nvoid emit(const string& s){cout<<char(34);for(unsigned char c:s){if(c==34||c==92)cout<<char(92)<<c;else if(c<32)cout<<char(92)<<\"u\"<<hex<<setw(4)<<setfill('0')<<int(c)<<dec;else cout<<c;}cout<<char(34);}\nvoid emit(bool value){cout<<(value?\"true\":\"false\");}\ntemplate<class T> void emit(const T& value){cout<<value;}\ntemplate<class T> void emit(const vector<T>& values){cout<<\"[\";for(size_t i=0;i<values.size();i++){if(i)cout<<\",\";emit(values[i]);}cout<<\"]\";}\nvoid emit(ListNode* node){vector<int> values;unordered_set<ListNode*> seen;while(node){if(!seen.insert(node).second)throw runtime_error(\"Cyclic output list\");values.push_back(node->val);node=node->next;}emit(values);}\nvoid emit(TreeNode* root){vector<TreeNode*> q{root};vector<optional<int>> values;unordered_set<TreeNode*> seen;for(size_t i=0;i<q.size();i++){auto n=q[i];if(!n){values.push_back(nullopt);continue;}if(!seen.insert(n).second)throw runtime_error(\"Repeated tree node\");values.push_back(n->val);q.push_back(n->left);q.push_back(n->right);}while(!values.empty()&&!values.back())values.pop_back();cout<<\"[\";for(size_t i=0;i<values.size();i++){if(i)cout<<\",\";if(values[i])cout<<*values[i];else cout<<\"null\";}cout<<\"]\";}\n\n#include \"D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/task-agent/cpp-remaining30-20261202/coding-2/workspace/solution.cpp\"\nint main(){cout<<setprecision(17)<<\"[\";\n try { ListNode* l1 = toList(vector<int>{1,2});\nListNode* l2 = toList(vector<int>{9});\nSolution instance; using Expected = ListNode* (Solution::*)(ListNode*,ListNode*); Expected method = &Solution::addTwoNumbers;\nemit((instance.*method)(l1,l2)); } catch(const exception& e){cerr<<e.what();return 2;}\ncout<<\",\"; try { ListNode* l1 = toList(vector<int>{0});\nListNode* l2 = toList(vector<int>{0});\nSolution instance; using Expected = ListNode* (Solution::*)(ListNode*,ListNode*); Expected method = &Solution::addTwoNumbers;\nemit((instance.*method)(l1,l2)); } catch(const exception& e){cerr<<e.what();return 2;}\ncout<<\",\"; try { ListNode* l1 = toList(vector<int>{9,9,9});\nListNode* l2 = toList(vector<int>{1});\nSolution instance; using Expected = ListNode* (Solution::*)(ListNode*,ListNode*); Expected method = &Solution::addTwoNumbers;\nemit((instance.*method)(l1,l2)); } catch(const exception& e){cerr<<e.what();return 2;}\ncout<<\",\"; try { ListNode* l1 = toList(vector<int>{2});\nListNode* l2 = toList(vector<int>{3,4});\nSolution instance; using Expected = ListNode* (Solution::*)(ListNode*,ListNode*); Expected method = &Solution::addTwoNumbers;\nemit((instance.*method)(l1,l2)); } catch(const exception& e){cerr<<e.what();return 2;}\ncout<<\",\"; try { ListNode* l1 = toList(vector<int>{9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9});\nListNode* l2 = toList(vector<int>{1});\nSolution instance; using Expected = ListNode* (Solution::*)(ListNode*,ListNode*); Expected method = &Solution::addTwoNumbers;\nemit((instance.*method)(l1,l2)); } catch(const exception& e){cerr<<e.what();return 2;}\ncout<<\"]\";}");
 const compiled=spawnSync("g++",['-std=c++17','-O2','-pipe',sourcePath,'-o',binaryPath],{encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
 if(compiled.error||compiled.status!==0)throw new Error('C++ compilation failed: '+(compiled.error?.message||compiled.stderr));
 const executed=spawnSync(binaryPath,[],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
 if(executed.error||executed.status!==0)throw new Error('C++ execution failed: '+(executed.error?.message||executed.stderr||executed.status));
 outputs=JSON.parse(executed.stdout);assert(Array.isArray(outputs)&&outputs.length===tests.length,'Invalid C++ test output');
} finally { rmSync(buildDir,{recursive:true,force:true}); }
let nextOutput=0;
function solve(){return outputs[nextOutput++];}

 assert.equal(typeof solve,'function','Export solve(input) from solution.ts');
 for(let i=0;i<tests.length;i++){try{const actual=await solve(structuredClone(tests[i].input));assert.deepEqual(normalize(actual),normalize(tests[i].expected));passed++;}catch(e){failures.push('case '+i+': '+String(e.message).slice(0,1000));}}
}catch(e){failures.push('load: '+String(e.message).slice(0,1000));}
console.log(JSON.stringify({passed,total:tests.length,failures,timedOut:false}));
process.exitCode=passed===tests.length?0:1;
