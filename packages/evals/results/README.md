# 评测集与结果

本目录归档截至 2026-12-02 的评测文本证据。原始运行目录保留在本地 `.eval`，导出过程未改写原始文件；目录包含历史失败、余额不足等中断批次，不能将所有批次混合计算通过率。

## 评测集

数据文件已随代码纳入 Git：

- [LeetCode 固定 40 题元数据](../fixtures/task-agent/hot100.json)：30 道 Medium、10 道 Hard。
- [完整中文题面](../fixtures/task-agent/full-statements.json) 与 [C++ 模板](../fixtures/task-agent/cpp-templates.json)。
- [SWE-bench Verified 数据说明](../fixtures/swebench-verified/README.md)：固定官方版本的 500 题，包含模型输入、判分参考数据及来源清单。运行时不向模型暴露参考补丁或隐藏测试。

题面和评测数据保留原作者及官方数据集的权利与许可，仅用于项目评测；不将其视为本项目原创内容。

## 主要结果入口

| 内容 | 报告 | 说明 |
| --- | --- | --- |
| 算法 40 题 | [总览](task-agent/current-full-20261201/overview.md) / [详细报告](task-agent/current-full-20261201/report.md) | TypeScript 历史版本，30 Medium + 10 Hard；40/40、213/213 本地用例，两组互补复测汇总 |
| C++17 首批 10 题 | [报告](task-agent/cpp-pilot10-20261201/report.md) | 固定前 10 道 Medium，10/10、57/57 本地用例；没有完成全量 40 题 C++ 重测 |
| SWE-bench 当前 20 题 | [最新记录汇总](swebench-verified/latest20.md) | 18 通过、2 未解决，包含不同批次及重试；原 15 题汇总保留 |
| 新增 SWE-bench 五题 | [报告](swebench-verified/extension5-20261202/report.md) | 官方 4/5，通过固定选题一次运行取得 |
| 五题三类故障恢复 | [报告](recovery/five-tasks-20261202/report.md) / [统计](recovery/five-tasks-20261202/summary.json) | 5 次无故障对照全部合格；15 次故障状态保留 15/15、代码验收 15/15、完整完成 12/15 |
| SWE-bench 13 题重测 | [报告](swebench-verified/passed13-retest-20261202/report.md) / [合并统计](swebench-verified/passed13-retest-20261202/final-summary.json) | 13/13 官方通过；12/13 正常完成任务；14 个目标测试、2086 个回归测试通过 |
| Seaborn-3069 重测 | [说明](swebench-verified/replan-seaborn-20261202/notes.md) | 官方通过；10 分钟超时，停在 verifying |
| Pylint-4970 最新运行 | [运行结果](swebench-verified/guards-pylint-1201/pylint-dev__pylint-4970/agent-result.json) | 仍未解决，完整官方判分见该批次 logs 目录 |

项目作者另反馈：人工抽取 10 道算法题提交至 LeetCode 均获 Accepted。仓库尚无对应提交编号、逐题名单或判题凭证；本地报告中的“未提交官方判题”描述的是当次自动评测，保留原文，不追溯改写为线上 AC。

历史定向工具场景与故障恢复试跑保留在 `task-agent/`。本轮恢复评测使用 3 道 C++ 与 2 道 Scikit-learn 任务，每类故障各 5 次：进程崩溃完整通过 5/5、MCP 重启 3/5、API 中断 4/5。崩溃恢复包含脚本代替用户的 Hash 核查后确认；MCP fixture 是只读服务。另有 10 次早期资格筛选，记录保留且不混入正式 15 次故障分母。

## 归档范围与路径

包含可用的批次协议、报告、逐题结果、模型补丁、算法题解、审批记录、模型用量、Session JSONL、Turn Trace、官方判分日志与源码快照。排除被测仓库完整工作区、Git index、依赖、压缩包、可执行文件、模型凭据和用户配置。

- `manifest.json` 记录首轮导出的 2743 份原始文件；`manifest-20261202-recovery.json` 记录新增五题和恢复评测归档的文件清单、大小及 SHA256。原始字节保持不变；索引和最新 20 题汇总为另行生成的说明文件。
- 原始报告中的绝对路径和 `.eval` 路径是当时的本机位置，不保证在其他机器可用。将 `.eval/task-agent/...`、`.eval/swebench-verified/...` 分别映射到本目录同名子目录即可查看归档。
- Scikit-learn-12585 曾因 Windows 长路径使用外部短目录运行：旧短目录对应 `swebench-verified/short-path-12585-20261201/`，本轮短目录对应 `swebench-verified/short-path-12585-20261202/`。原始 Session、协议和判分在这些目录中。
- 原始汇总可能引用此前已按要求删除的 Django-10097 与 Requests-1724 产物；删除明细保存在 `swebench-verified/cleanup-20261202.json`，它们均不在当前 20 题中。
- `.eval` 继续被忽略，新运行不会自动进入 Git；发布新结果时应重复筛选与凭据检查。

归档成绩描述已有运行，重现需要自行配置模型、编译器和 Docker／官方 Harness；不要把参考答案、结果日志与隐藏测试挂载进 Agent 工作区。

本轮源码与结果均在同一提交中归档。新增评测运行器见 [恢复评测说明](../src/recovery/README.md)。原始报告的短运行目录 `.task-tools/r5c-1202` 对应 `recovery/five-tasks-20261202`；资格筛选原运行目录对应其 `qualification-history` 子目录。归档中包含被测代码和历史失败日志，运行新评测时应继续将它们与模型工作区隔离。
