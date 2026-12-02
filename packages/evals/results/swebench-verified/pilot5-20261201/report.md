# SWE-bench Verified 五题试跑结果

模型：deepseek-flash；每题保留一次有效运行（无效运行另列）；官方 Harness：5.0.2；数据版本：78f471bf655a3137b2e8a75af1501690ec009ec3。

计划 5 题，生成补丁 5 题，取得官方判分 5 题，解决 4 题；运行器/Harness 显式标记的基础设施错误 0 题。
标准补丁对照未通过的题：1。原始官方判分保留；这类题暂不据此认定 Agent 编码失败。
推理源码快照校验：与 protocol 的运行前哈希一致。
当前工作树源码与该快照：不同；本次所有模型运行结束后已修复准备流程，快照保留本次使用的原版。
最新官方判分 ID：pilot5-20261201-django-valid-lf；每题来源见 grading-sources.json；已修复且保留记录的环境准备故障：2。

| 题号 | 任务状态 | 官方判分 | 工具调用/错误/拒绝 | 模型请求 |
| --- | --- | --- | --- | --- |
| psf__requests-1142 | completed | 通过 | 32/5/0 | 30 |
| pytest-dev__pytest-10081 | completed | 通过 | 43/4/1 | 41 |
| django__django-10097 | completed | 未解决；标准补丁亦未通过 | 42/1/1 | 39 |
| sympy__sympy-12096 | completed | 通过 | 69/4/0 | 60 |
| scikit-learn__scikit-learn-11310 | completed | 通过 | 46/3/1 | 43 |

## 解释与限制

django__django-10097 标准补丁对照：resolved=false；验收失败项与 Agent 完全相同=true。详见 gold-controls.json 对应的 gold/report.json 和原始测试日志。该对照不调用模型。
通过以官方 resolved 为准，Agent 自报完成或本地检查通过不等于官方通过。此处是五道低难度、跨仓库试跑，不能外推为完整 500 题成绩。
模型请求统计包含意图分类；usage 和 cost 是返回用量及目录估算，不能替代账单。
Django 因准备过程与推理并发、覆盖 Agent 测试文件而废弃一次运行；未作为编码失败计分。其后完整同步准备再运行一次，原始记录保留在 invalid-attempt.json。实际共 6 次 Agent 运行，其中 5 次有效；废弃运行的模型请求 109 次另记，不计入表中有效请求。
Windows 初次未适配 LF 的判分无效；Django 无效尝试的补丁还混入了解包文件，原补丁和字节核对证明已保留。换行传输及基线规范化本身不修改模型代码或测试规则；另行作废并重做的 Django 运行已在上文明确列出。最终使用每题 grading-sources.json 指向的官方判分。
scikit-learn 额外保留官方镜像中的编译扩展以支持导出源码后的本地验证，来源和说明保存在该题目录。
各题目录含 prompt.txt、job.json、image.json、approvals.jsonl、usage.jsonl、model.patch、agent-result.json、session-path.txt、Session JSONL 及 .traces/。官方逐测试明细在 logs/run_evaluation/*-lf/ 下。
