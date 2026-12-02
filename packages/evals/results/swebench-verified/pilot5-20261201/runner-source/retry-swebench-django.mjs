import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadSwebenchTasks} from '../pi-main/packages/evals/src/swebench/dataset.ts';
const repository=fileURLToPath(new URL('../pi-main/',import.meta.url));
const output=join(repository,'packages/evals/.eval/swebench-verified/pilot5-20261201');
const id=process.argv[2]??'django__django-10097',root=join(output,id),workspace=join(root,'workspace'),gitDir=join(root,'baseline.git');
if(!JSON.parse(readFileSync(join(output,'protocol.json'),'utf8')).ids.includes(id))throw new Error('Not in fixed cohort');
if(existsSync(join(root,'session-path.txt')))throw new Error('Refusing a second model attempt');
const task=loadSwebenchTasks().find(task=>task.instance_id===id);
const image=`swebench/sweb.eval.x86_64.${task.repo.replace('/','_1776_')}-${id.split('-').at(-1)}:latest`,container=`pi-swe-preparation-retry-${process.pid}`;
function run(exe,args,cwd=root){const r=spawnSync(exe,args,{cwd,timeout:660000,maxBuffer:16*1024*1024,windowsHide:true});if(r.status!==0)throw new Error(r.stderr?.toString()||r.error?.message);return r.stdout;}
const gitArgs=['-c','core.autocrlf=false','-c','core.filemode=false',`--git-dir=${gitDir}`,`--work-tree=${workspace}`];
try{
  const archive=join(root,'baseline.tar');
  if(!existsSync(archive)) {
    run('docker',['run','-d','--network','none','--name',container,image,'tail','-f','/dev/null']);
    writeFileSync(archive,run('docker',['exec','-w','/testbed',container,'git','archive','--format=tar',task.base_commit]));
    run('docker',['rm','-f',container]);
    run('python',[join(repository,'packages/evals/scripts/extract-swebench.py'),archive,workspace]);
  }
  writeFileSync(join(root,'image.json'),run('docker',['image','inspect',image]));
  run('git',['init','--bare',gitDir]);
  run('git',[...gitArgs,'add','--force','.'],workspace);
  run('docker',['run','-d','--network','none','--mount',`type=bind,source=${workspace},target=/testbed`,'--name',container,image,'tail','-f','/dev/null']);
  const job={task,root,container,modelId:'deepseek-flash'};
  const jobPath=join(root,'job.json');writeFileSync(jobPath,JSON.stringify(job,null,2));
  console.log(`Running first ${id} model attempt after preparation repair`);
  const r=spawnSync(process.execPath,['--import',new URL('../pi-main/packages/coding-agent/src/experimental/source-resolver.ts',import.meta.url).href,
    join(repository,'packages/evals/src/swebench/worker.ts'),jobPath],{cwd:workspace,timeout:660000,encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  writeFileSync(join(root,'worker.log'),(r.stdout??'')+(r.stderr??''));
  run('git',[...gitArgs,'add','-N','.'],workspace);
  const patch=run('git',[...gitArgs,'diff','--binary','--no-ext-diff'],workspace).toString('utf8');
  writeFileSync(join(root,'model.patch'),patch);
  const agent=JSON.parse(readFileSync(join(root,'agent-result.json'),'utf8'));
  writeFileSync(join(root,'preparation-retry-result.json'),JSON.stringify({instance_id:id,status:r.status===0?'prediction_generated':'agent_error',agent,
    workerExit:r.status,workerError:r.error?.message,patchBytes:Buffer.byteLength(patch),preparationHistory:JSON.parse(readFileSync(join(root,'infrastructure-error.json'),'utf8'))},null,2));
  console.log(`${id} model attempt finished`);
}finally{spawnSync('docker',['rm','-f',container],{windowsHide:true,timeout:30000});}
