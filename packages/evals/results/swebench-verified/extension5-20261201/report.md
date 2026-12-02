# SWE-bench Verified 5 题试跑结果

本轮结论：3 题通过、1 题确认修复不完整（Seaborn）、1 题环境阻塞（Requests；标准补丁也受证书和网络错误影响）。5 题均已运行并取得官方判分。

分析与准备故障记录：[本轮问题分析](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/extension5-20261201/failure-analysis.md)。

模型：deepseek-flash；每题保留一次有效运行（无效运行另列）；官方 Harness：5.0.2；数据版本：78f471bf655a3137b2e8a75af1501690ec009ec3。

计划 5 题，生成补丁 5 题，取得官方判分 5 题，解决 3 题；运行器/Harness 显式标记的基础设施错误 0 题。
标准补丁对照未通过的题：1。原始官方判分保留；这类题暂不据此认定 Agent 编码失败。
推理源码快照校验：与 protocol 的运行前哈希一致。
当前工作树源码与该快照：一致。
最新官方判分 ID：extension5-20261201-lf；每题来源见 grading-sources.json；已修复且保留记录的环境准备故障：1。

| 题号 | 任务状态 | 官方判分 | 工具调用/错误/拒绝 | 模型请求 |
| --- | --- | --- | --- | --- |
| mwaskom__seaborn-3069 | executing | 未解决 | 100/4/1 | 85 |
| psf__requests-1724 | completed | 未解决；标准补丁亦未通过 | 49/4/1 | 43 |
| pytest-dev__pytest-5262 | completed | 通过 | 40/2/1 | 38 |
| sympy__sympy-12481 | completed | 通过 | 34/6/0 | 35 |
| scikit-learn__scikit-learn-12585 | completed | 通过 | 27/3/0 | 27 |

## 解释与限制

mwaskom__seaborn-3069 标准补丁对照：resolved=true；验收失败项与 Agent 完全相同=false。详见 gold-controls.json 对应的 gold/report.json 和原始测试日志。该对照不调用模型。
psf__requests-1724 标准补丁对照：resolved=false；验收失败项与 Agent 完全相同=false。详见 gold-controls.json 对应的 gold/report.json 和原始测试日志。该对照不调用模型。
通过以官方 resolved 为准，Agent 自报完成或本地检查通过不等于官方通过。此处为少量低难度、跨仓库试跑，不能外推为完整 500 题成绩。
模型请求统计包含意图分类；usage 和 cost 是返回用量及目录估算，不能替代账单。
本轮没有因基础设施原因废弃的模型运行。
脚本与补丁采用 LF 换行传输；历史无效运行与准备故障单独保留，不覆盖历史记录。最终使用每题 grading-sources.json 指向的官方判分。
需要编译的仓库在建立基线之前保留官方镜像的构建产物及生成文件，之后才启动模型。
各题目录含 prompt.txt、job.json、image.json、approvals.jsonl、usage.jsonl、model.patch、agent-result.json、session-path.txt、Session JSONL 及 .traces/。官方逐测试明细在 logs/run_evaluation/*-lf/ 下。

scikit-learn 的实际工作目录、Session、Trace 位于较短的 `D:/AI智能体开发/实习项目/项目7/.task-tools/swe12585-20261201/scikit-learn__scikit-learn-12585/`，由该题 preparation-recovery.json 和 session-path.txt 指向；原始长路径准备失败记录保留。

artifact-audit.json 已核对 5 题补丁与 predictions 一致、Session 存在且均有已完成的 Trace 文件。
