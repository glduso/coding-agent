# SWE-bench Verified 1 题试跑结果

模型：deepseek-flash；每题保留一次有效运行（无效运行另列）；官方 Harness：5.0.2；数据版本：78f471bf655a3137b2e8a75af1501690ec009ec3。

计划 1 题，生成补丁 1 题，取得官方判分 1 题，解决 1 题；运行器/Harness 显式标记的基础设施错误 0 题。
标准补丁对照未通过的题：0。原始官方判分保留；这类题暂不据此认定 Agent 编码失败。
推理源码快照校验：与 protocol 的运行前哈希一致。
当前工作树源码与该快照：一致。
最新官方判分 ID：replan-seaborn-run-1202-lf；每题来源见 grading-sources.json；已修复且保留记录的环境准备故障：0。

| 题号 | 任务状态 | 官方判分 | 工具调用/错误/拒绝 | 模型请求 |
| --- | --- | --- | --- | --- |
| mwaskom__seaborn-3069 | verifying | 通过 | 163/13/1 | 147 |

## 解释与限制

通过以官方 resolved 为准，Agent 自报完成或本地检查通过不等于官方通过。此处为少量低难度、跨仓库试跑，不能外推为完整 500 题成绩。
模型请求统计包含意图分类；usage 和 cost 是返回用量及目录估算，不能替代账单。
本轮没有因基础设施原因废弃的模型运行。
脚本与补丁采用 LF 换行传输；历史无效运行与准备故障单独保留，不覆盖历史记录。最终使用每题 grading-sources.json 指向的官方判分。
需要编译的仓库在建立基线之前保留官方镜像的构建产物及生成文件，之后才启动模型。
各题目录含 prompt.txt、job.json、image.json、approvals.jsonl、usage.jsonl、model.patch、agent-result.json、session-path.txt、Session JSONL 及 .traces/。官方逐测试明细在 logs/run_evaluation/*-lf/ 下。
