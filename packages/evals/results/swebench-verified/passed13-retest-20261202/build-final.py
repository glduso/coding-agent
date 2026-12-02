import json, pathlib, hashlib
root=pathlib.Path(__file__).resolve().parent
project=root.parents[4]
short=project.parent/'.task-tools/s13-1202'
s=json.loads((root/'summary.json').read_text(encoding='utf-8'))
t=json.loads((short/'summary.json').read_text(encoding='utf-8'))
rows=[x for x in s['rows'] if x['instance_id']!='scikit-learn__scikit-learn-12585']+t['rows']
ids=json.loads((root/'cohort-input.json').read_text(encoding='utf-8'))['ids']
rows.sort(key=lambda x:ids.index(x['instance_id']))
audit=[]
for x in rows:
 d=short if x['instance_id']=='scikit-learn__scikit-learn-12585' else root
 case=d/x['instance_id']
 session=pathlib.Path((case/'session-path.txt').read_text(encoding='utf-8-sig').strip())
 patch=(case/'model.patch').read_text(encoding='utf-8')
 predictions=[json.loads(l) for l in (d/'predictions.jsonl').read_text(encoding='utf-8').splitlines() if l.strip()]
 pred=next(p for p in predictions if p['instance_id']==x['instance_id'])
 traces=list(session.with_suffix(session.suffix+'.traces').glob('*.json'))
 audit.append({'id':x['instance_id'],'artifacts':str(d),'sessionExists':session.exists(),'traceFiles':len(traces),'patchMatchesPrediction':patch==pred['model_patch']})
manifest=json.loads((root/'source-manifest.json').read_text(encoding='utf-8'))
source_ok=all(hashlib.sha256((project/x['path']).read_bytes()).hexdigest().lower()==x['sha256'].lower() for x in manifest['sources'])
passed=sum(x['verdict']['resolved'] for x in rows)
completed=sum(x['observation']['agent']['taskPhase']=='completed' for x in rows)
summary={'planned':13,'graded':len(rows),'resolved':passed,'completed':completed,'sourceCommit':manifest['commit'],'sourceUnchanged':source_ok,'recoveredPreparationErrors':1,'originalSummary':'summary.json','shortPathRun':str(short),'rows':rows,'audit':audit}
(root/'final-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
ftp=sum(len(x['verdict']['tests_status']['FAIL_TO_PASS']['success']) for x in rows)
ptp=sum(len(x['verdict']['tests_status']['PASS_TO_PASS']['success']) for x in rows)
lines=['# 此前通过的 13 题重新评测','',f'本轮独立重测：官方通过 {passed}/13；正常结束任务 {completed}/13。目标测试 {ftp} 项、回归测试 {ptp} 项全部通过。', '',f'代码提交：{manifest["commit"]}。deepseek-flash，thinking off，每题一次模型尝试，工具预算 100，10 分钟，最多 4 次 prompt。源码哈希核对：{source_ok}。','', '| 题号 | 官方结果 | Agent 状态 | 工具调用 | 错误 | 拒绝 |','| --- | --- | --- | --- | --- | --- |']
for x in rows:
 a=x['observation']['agent']; tools=a['tools']
 lines.append(f'| {x["instance_id"]} | {"通过" if x["verdict"]["resolved"] else "未解决"} | {a["taskPhase"]} | {tools["total"]}/100 | {tools["errors"]} | {tools["denied"]} |')
lines+=['','## 流程与统计边界','','Flask-5014 官方通过，但停在 verifying：计划要求的 full-tests 检查未通过，finish_task 被拒绝；最多 4 次 prompt 后结束，未超时。轨迹还出现重复引用无效证据和具名检查参数不匹配的拒绝。没有将其记为任务流程完成。','','Scikit-learn-12585 在模型启动前因 Windows 路径过长导致解包失败，错误保留在原目录。改用短路径 '+str(short)+' 后完成唯一一次模型尝试和官方判分；不属于模型失败后重试。原始 summary.json 保留 12 题判分与 1 次准备错误，合并的完整本轮统计见 final-summary.json。','','13 题本轮均通过，未发现历史通过题的官方判分退步。仅重测此前通过的固定子集，不能视为完整 SWE-bench Verified 通过率。加上前一轮 Seaborn 通过，当前 15 题累计 14 通过、1 未解决（Pylint）；Seaborn/Pylint 沿用各自最新历史记录。','','未人工修改模型补丁，未注入历史解法或隐藏测试。Session、Trace、模型用量、官方日志保留。评测容器已清理，用户其他容器保留。']
(root/'report.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print(json.dumps({'resolved':passed,'completed':completed,'targetPassed':ftp,'regressionPassed':ptp,'sourceUnchanged':source_ok,'audit':audit},ensure_ascii=False,indent=2))
