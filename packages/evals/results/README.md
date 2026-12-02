# 评测集与结果

本目录归档截至 2026-12-02 的评测文本证据。原始运行目录保留在本地 `.eval`，导出过程未改写原始文件；目录包含历史失败、余额不足等中断批次，不能将所有批次混合计算通过率。

## 评测集

数据文件已随代码纳入 Git：

- [LeetCode 固定 40 题元数据](../fixtures/task-agent/hot100.json)：30 道 Medium、10 道 Hard。
- [完整中文题面](../fixtures/task-agent/full-statements.json) 与 [C++ 模板](../fixtures/task-agent/cpp-templates.json)。
- [SWE-bench Verified 数据说明](../fixtures/swebench-verified/README.md)：固定官方版本的 500 题，包含模型输入、判分参考数据及来源清单。运行时不向模型暴露参考补丁或隐藏测试。

题面和评测数据保留原作者及官方数据集的权利与许可，仅用于项目评测；不将其视为本项目原创内容。

## 三类评测汇总

| 类别 | 汇总结果 | 结果入口 |
| --- | --- | --- |
| 力扣算法题 | C++17：30 道 Medium、10 道 Hard，本地 40/40、213/213 用例通过，完整任务结束 40/40；历史人工抽取 10 题线上提交全部 Accepted | [C++ 40 题汇总](task-agent/cpp-current40-20261202/report.md) / [结构化结果](task-agent/cpp-current40-20261202/summary.json) / [TypeScript 历史记录](task-agent/current-full-20261201/overview.md) |
| SWE-bench Verified | 20 道真实仓库任务，累计 18/20 通过官方 Harness；Pylint-4970、SymPy-11618 未解决 | [逐题汇总](swebench-verified/latest20.md) / [结构化结果](swebench-verified/latest20.json) |
| 任务恢复 | 5 次无故障对照全部合格；15 次故障状态保留 15/15、代码验收 15/15、完整任务完成 12/15 | [报告](recovery/five-tasks-20261202/report.md) / [结构化结果](recovery/five-tasks-20261202/summary.json) / [运行说明](../src/recovery/README.md) |

### 统计范围

**力扣**：C++17 使用官方函数／类入口，40 题由原 10 题与其余 30 题两个互补批次汇总，分别通过 57/57、156/156 用例；合计 40/40 代码验收及完整任务结束，213/213 用例通过。每题各一次模型尝试，未人工修复题解、未择优重跑；并非当前版本统一重跑。原 TypeScript 成绩保留。线上 10 题 Accepted 是历史人工提交反馈，没有逐题提交编号或判题凭证；本轮 C++ 30 题没有线上提交，不能将本地测试解读为全部官方 AC。

**SWE-bench**：采用固定小规模选题，累计结果包含不同版本和重测，不是完整 500 题基准或统一版本首次通过率。补丁是否通过官方测试与 Agent 是否完整结束任务分别统计。恢复评测中的重复任务不增加这 20 道独立题目的分母。

**任务恢复**：使用 C++ 49、128、11，以及 Scikit-learn-10297、11310；每题分别接受三类故障。进程崩溃完整通过 5/5、MCP 重启 3/5、API 中断 4/5。崩溃恢复包含脚本在 Hash 核查后代替用户确认；MCP fixture 为只读服务。另有 10 次早期资格筛选，记录保留且不混入正式 15 次故障分母。历史工具选择场景和恢复试跑仍在 `task-agent/`，不并入上述正式结果。

## 归档范围与路径

包含可用的批次协议、报告、逐题结果、模型补丁、算法题解、审批记录、模型用量、Session JSONL、Turn Trace、官方判分日志与源码快照。排除被测仓库完整工作区、Git index、依赖、压缩包、可执行文件、模型凭据和用户配置。

- `manifest.json` 记录首轮导出的 2743 份原始文件；`manifest-20261202-recovery.json` 记录新增五题和恢复评测归档的文件清单、大小及 SHA256。`manifest-20261202-cpp40.json` 记录 C++ 30 题及 40 题汇总的归档文件。原始字节保持不变；索引和汇总为另行生成的说明文件。
- 原始报告中的绝对路径和 `.eval` 路径是当时的本机位置，不保证在其他机器可用。将 `.eval/task-agent/...`、`.eval/swebench-verified/...` 分别映射到本目录同名子目录即可查看归档。
- Scikit-learn-12585 曾因 Windows 长路径使用外部短目录运行：旧短目录对应 `swebench-verified/short-path-12585-20261201/`，本轮短目录对应 `swebench-verified/short-path-12585-20261202/`。原始 Session、协议和判分在这些目录中。
- 原始汇总可能引用此前已按要求删除的 Django-10097 与 Requests-1724 产物；删除明细保存在 `swebench-verified/cleanup-20261202.json`，它们均不在当前 20 题中。
- `.eval` 继续被忽略，新运行不会自动进入 Git；发布新结果时应重复筛选与凭据检查。

归档成绩描述已有运行，重现需要自行配置模型、编译器和 Docker／官方 Harness；不要把参考答案、结果日志与隐藏测试挂载进 Agent 工作区。

评测源码快照与结果一并归档。恢复评测运行器见 [恢复评测说明](../src/recovery/README.md)。原始报告的短运行目录 `.task-tools/r5c-1202` 对应 `recovery/five-tasks-20261202`；资格筛选原运行目录对应其 `qualification-history` 子目录。归档中包含被测代码和历史失败日志，运行新评测时应继续将它们与模型工作区隔离。

C++ 30 题的协议、逐题题解、独立验收、Session、Trace、用量、题面读取与测试完整性审计见 `task-agent/cpp-remaining30-20261202/`。复用现有运行器可用 `--suite coding --offset 10 --limit 30` 选择相同题目；须另行指定新的 `--output` 目录。
