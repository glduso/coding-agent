import assert from 'node:assert/strict';
const tests=[{"input":{"candidates":[2,3,5],"target":8},"expected":[[2,2,2,2],[2,3,3],[3,5]]},{"input":{"candidates":[2],"target":1},"expected":[]},{"input":{"candidates":[2,3],"target":6},"expected":[[2,2,2],[3,3]]},{"input":{"candidates":[7,2],"target":7},"expected":[[7]]},{"input":{"candidates":[1],"target":3},"expected":[[1,1,1]]}];
const mode="nested-sets";
function compare(a,b) {
 if(Array.isArray(a)&&Array.isArray(b)){for(let i=0;i<Math.min(a.length,b.length);i++){const c=compare(a[i],b[i]);if(c)return c;}return a.length-b.length;}
 return typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));
}
function normalize(value){if(mode==='exact')return value;assert(Array.isArray(value));return value.map(v=>mode==='nested-sets'?(assert(Array.isArray(v)),[...v].sort(compare)):v).sort(compare);}
let passed=0;const failures=[];
try {
 const {solve}=await import("file:///D:/AI%E6%99%BA%E8%83%BD%E4%BD%93%E5%BC%80%E5%8F%91/%E5%AE%9E%E4%B9%A0%E9%A1%B9%E7%9B%AE/%E9%A1%B9%E7%9B%AE7/pi-main/packages/evals/.eval/task-agent/passed-retest-funded-20261201/coding-39/workspace/solution.ts");
 assert.equal(typeof solve,'function','Export solve(input) from solution.ts');
 for(let i=0;i<tests.length;i++){try{const actual=await solve(structuredClone(tests[i].input));assert.deepEqual(normalize(actual),normalize(tests[i].expected));passed++;}catch(e){failures.push('case '+i+': '+String(e.message).slice(0,1000));}}
}catch(e){failures.push('load: '+String(e.message).slice(0,1000));}
console.log(JSON.stringify({passed,total:tests.length,failures,timedOut:false}));
process.exitCode=passed===tests.length?0:1;
