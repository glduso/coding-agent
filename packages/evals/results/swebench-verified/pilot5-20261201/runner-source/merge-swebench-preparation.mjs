import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../pi-main/packages/evals/.eval/swebench-verified/pilot5-20261201/',import.meta.url));
const protocol=JSON.parse(readFileSync(join(root,'protocol.json'),'utf8'));
const observations=JSON.parse(readFileSync(join(root,'observations.json'),'utf8'));
for(const id of protocol.ids){
  const file=join(root,id,'preparation-retry-result.json');
  if(!existsSync(file))continue;
  const index=observations.findIndex(row=>row.instance_id===id);
  observations[index]=JSON.parse(readFileSync(file,'utf8'));
}
const predictions=[];
for(const id of protocol.ids){
  const row=observations.find(row=>row.instance_id===id),file=join(root,id,'model.patch');
  if(existsSync(file)&&row.status!=='infrastructure_error')predictions.push({instance_id:id,model_name_or_path:protocol.modelId,model_patch:readFileSync(file,'utf8')});
}
writeFileSync(join(root,'observations.json'),JSON.stringify(observations,null,2));
writeFileSync(join(root,'predictions.jsonl'),predictions.map(row=>JSON.stringify(row)).join('\n')+'\n');
console.log(JSON.stringify({predictions:predictions.length,observations:observations.map(({instance_id,status})=>({instance_id,status}))},null,2));
