import assert from 'node:assert/strict';
const tests=[{"input":{"nums":[-2,0,1,1,2]},"expected":[[-2,0,2],[-2,1,1]]},{"input":{"nums":[0,0,0]},"expected":[[0,0,0]]},{"input":{"nums":[1,2,3]},"expected":[]},{"input":{"nums":[]},"expected":[]},{"input":{"nums":[-1,-1,2,2,0]},"expected":[[-1,-1,2]]},{"input":{"nums":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]},"expected":[[0,0,0]]}];
const mode="nested-sets";
function compare(a,b) {
 if(Array.isArray(a)&&Array.isArray(b)){for(let i=0;i<Math.min(a.length,b.length);i++){const c=compare(a[i],b[i]);if(c)return c;}return a.length-b.length;}
 return typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));
}
function normalize(value){if(mode==='exact')return value;assert(Array.isArray(value));return value.map(v=>mode==='nested-sets'?(assert(Array.isArray(v)),[...v].sort(compare)):v).sort(compare);}
let passed=0;const failures=[];
try {
 const {solve}=await import("file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/.eval/task-agent/passed-retest-funded-20261201/coding-15/workspace/solution.ts");
 assert.equal(typeof solve,'function','Export solve(input) from solution.ts');
 for(let i=0;i<tests.length;i++){try{const actual=await solve(structuredClone(tests[i].input));assert.deepEqual(normalize(actual),normalize(tests[i].expected));passed++;}catch(e){failures.push('case '+i+': '+String(e.message).slice(0,1000));}}
}catch(e){failures.push('load: '+String(e.message).slice(0,1000));}
console.log(JSON.stringify({passed,total:tests.length,failures,timedOut:false}));
process.exitCode=passed===tests.length?0:1;
