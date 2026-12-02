import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadSwebenchTasks} from '../pi-main/packages/evals/src/swebench/dataset.ts';
const repository=fileURLToPath(new URL('../pi-main/',import.meta.url));
const output=join(repository,'packages/evals/.eval/swebench-verified/pilot5-20261201');
const id='django__django-10097',caseRoot=join(output,id),root=join(caseRoot,'valid-attempt'),workspace=join(root,'workspace'),gitDir=join(root,'baseline.git');
if(existsSync(root))throw new Error('Refusing to overwrite an attempt');
mkdirSync(workspace,{recursive:true});
const task=loadSwebenchTasks().find(task=>task.instance_id===id),container=`pi-swe-django-valid-${process.pid}`;
const image='swebench/sweb.eval.x86_64.django_1776_django-10097:latest';
function run(exe,args,cwd=root){const r=spawnSync(exe,args,{cwd,timeout:660000,maxBuffer:64*1024*1024,windowsHide:true});if(r.status!==0)throw new Error(r.stderr?.toString()||r.error?.message);return r.stdout;}
try{
  console.log('Extracting complete Django baseline before starting any model process');
  run('python',[join(repository,'packages/evals/scripts/extract-swebench.py'),join(caseRoot,'baseline.tar'),workspace]);
  console.log('Extraction complete; indexing baseline');
  run('git',['init','--bare',gitDir]);
  const gitArgs=['-c','core.autocrlf=false','-c','core.filemode=false',`--git-dir=${gitDir}`,`--work-tree=${workspace}`];
  run('git',[...gitArgs,'add','--force','.'],workspace);
  run('docker',['run','-d','--network','none','--env','PYTHONPATH=/testbed','--mount',`type=bind,source=${workspace},target=/testbed`,'--name',container,image,'tail','-f','/dev/null']);
  const job={task,root,container,modelId:'deepseek-flash'};
  const jobPath=join(root,'job.json');writeFileSync(jobPath,JSON.stringify(job,null,2));
  writeFileSync(join(caseRoot,'invalid-attempt.json'),JSON.stringify({reason:'Baseline extraction overlapped with inference and overwrote tests/validators/tests.py; the original Session records applied then conflict with the original baseline hash. This attempt is invalid infrastructure evidence.',agent:JSON.parse(readFileSync(join(caseRoot,'agent-result.json'),'utf8')),replacement:root},null,2));
  console.log('Starting clean Django model attempt; PYTHONPATH points to modified source');
  const r=spawnSync(process.execPath,['--import',new URL('../pi-main/packages/coding-agent/src/experimental/source-resolver.ts',import.meta.url).href,
    join(repository,'packages/evals/src/swebench/worker.ts'),jobPath],{cwd:workspace,timeout:660000,encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  writeFileSync(join(root,'worker.log'),(r.stdout??'')+(r.stderr??''));
  run('git',[...gitArgs,'add','-N','.'],workspace);
  const patch=run('git',[...gitArgs,'diff','--binary','--no-ext-diff'],workspace).toString('utf8');
  writeFileSync(join(root,'model.patch'),patch);
  copyFileSync(join(caseRoot,'model.patch'),join(caseRoot,'model-invalid-attempt.patch'));
  writeFileSync(join(caseRoot,'model.patch'),patch);
  const agent=JSON.parse(readFileSync(join(root,'agent-result.json'),'utf8'));
  const observations=JSON.parse(readFileSync(join(output,'observations.json'),'utf8'));
  observations[observations.findIndex(row=>row.instance_id===id)]={instance_id:id,status:r.status===0?'prediction_generated':'agent_error',agent,workerExit:r.status,workerError:r.error?.message,patchBytes:Buffer.byteLength(patch),preparationHistory:JSON.parse(readFileSync(join(caseRoot,'invalid-attempt.json'),'utf8'))};
  writeFileSync(join(output,'observations.json'),JSON.stringify(observations,null,2));
  const predictions=protocolIds().map(id=>({instance_id:id,model_name_or_path:'deepseek-flash',model_patch:readFileSync(join(output,id,'model.patch'),'utf8')}));
  writeFileSync(join(output,'predictions.jsonl'),predictions.map(row=>JSON.stringify(row)).join('\n')+'\n');
  console.log('Clean Django model attempt finished');
}finally{spawnSync('docker',['rm','-f',container],{windowsHide:true,timeout:30000});}
function protocolIds(){return JSON.parse(readFileSync(join(output,'protocol.json'),'utf8')).ids;}
