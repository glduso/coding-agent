import {spawnSync} from 'node:child_process';
const args=process.argv.slice(2);
if(!args.length)throw new Error('Supply a test command');
const result=spawnSync('docker',['exec','-w','/testbed',"pi-swe-preparation-retry-41856",'/bin/bash','-lc','source /opt/miniconda3/etc/profile.d/conda.sh && conda activate testbed && exec "$@"','swebench-check',...args],{stdio:'inherit',timeout:120000});
if(result.error)console.error(result.error.message);
process.exit(result.status ?? 1);
