# Coding Agent

基于 [Pi](https://github.com/earendil-works/pi) 改造的编码智能体，接入 DeepSeek API，围绕计划审批、工具执行、持久化恢复和执行过程追踪构建任务闭环。保留 Pi 的 Agent Loop、终端界面、Session、模型接入与扩展体系。

## 核心能力

| 模块 | 实现与边界 |
| --- | --- |
| 任务规划与执行 | 区分编码、讨论、独立验证等意图；提交版本化计划，批准后执行，计划项附带验收条件与工具证据 |
| 工具权限 | 内置工具、扩展、MCP 与嵌套调用经过统一执行入口；写入受任务阶段约束，外部命令与 MCP 调用按具体参数确认 |
| 持久化与恢复 | 任务事件保存在 Session JSONL；文件操作记录修改前后 Hash，恢复时核查已执行、未执行或冲突，不盲目重放未知副作用 |
| 最终验证 | 计划声明必需检查及精确命令；最后一次修改后全部通过才允许结束任务；验证失败后可修订计划，重新审批 |
| Project–Session | 按启动目录或显式项目目录划分项目，一个项目支持多个独立会话 |
| 上下文管理 | 复用 Pi 摘要压缩，仅在模型请求视图裁剪较旧的大型成功输出；权威任务状态仍来自持久事件 |
| Skill 与 MCP | 复用 Pi 的发现、加载和连接机制，并接入统一权限；加载 Skill 不会自动授予执行权限 |
| 项目记忆 | 同项目跨会话检索长期事实；新增、修改和删除记忆逐次确认 |
| Turn Trace | 记录每次 turn 的模型与工具行为，支持查看和导出；与用于任务状态重放的 Event Log 分工明确 |

任务的典型路径：

```mermaid
flowchart LR
    A[接收编码请求] --> B[只读探索与规划]
    B --> C[等待计划审批]
    C --> D[执行与记录证据]
    D --> E[运行必需检查]
    E -->|全部通过| F[完成任务]
    E -->|需修订计划| C
```

这些权限约束属于应用运行时，不等同于操作系统沙箱。恢复机制不会自动回滚已发生的修改，也不自动证明任意外部命令的副作用。

## 本地运行

需要 Node.js 22.19 或更新版本，以及已配置的 DeepSeek 模型凭据。Windows 下在仓库根目录执行：

```powershell
npm.cmd ci --ignore-scripts
# 在当前终端配置 DEEPSEEK_API_KEY；不要将密钥写入仓库
./task-agent.ps1 --project 'D:\your-project'
```

模型接入沿用 Pi 的 provider 配置与凭据流程。可通过 `--model <模型ID>` 显式指定已配置的 DeepSeek 模型。

### Windows 提示“在此系统上禁止运行脚本”

如果运行 `task-agent.ps1` 时出现 `PSSecurityException` 或 `UnauthorizedAccess`，说明 PowerShell 执行策略阻止了 `.ps1` 脚本。可在仓库根目录直接使用 Node 启动，无需修改执行策略：

```powershell
node --import ./packages/coding-agent/src/experimental/source-resolver.ts ./packages/coding-agent/src/task-cli.ts --project 'D:\实习项目'
```

将 `D:\实习项目` 替换为实际需要操作的现有项目目录。模型凭据配置与脚本启动方式相同；也可在命令末尾添加 `--continue` 继续该项目最近的会话。

如果希望使用 `.ps1` 启动脚本，也可以仅在当前 PowerShell 窗口临时放行：

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
./task-agent.ps1 --project 'D:\实习项目'
```

`Process` 范围的设置随当前终端关闭而失效，不永久修改用户或系统策略；组织组策略仍可能覆盖它。参见 [Microsoft 执行策略说明](https://learn.microsoft.com/zh-cn/powershell/module/microsoft.powershell.core/about/about_execution_policies)。如果安装依赖时 `npm.ps1` 同样被拦截，使用 `npm.cmd ci --ignore-scripts`。

常用操作：

```powershell
./task-agent.ps1 --list-projects
./task-agent.ps1 --project 'D:\your-project' --list-sessions
./task-agent.ps1 --project 'D:\your-project' --continue
./task-agent.ps1 --session 'D:\path\session.jsonl'
```

在终端中使用 `/task show` 查看任务，`/task approve <版本>` 批准计划，`/task revise <要求>` 修改计划，`/task resume` 核查并继续任务。恢复会话后不会自动继续执行。

完整用法见 [任务运行时说明](packages/coding-agent/docs/task-runtime.md)。

## 评测结果

使用真实 DeepSeek API。算法评测与真实仓库修复评测分别保存，成绩按批次、版本和验收方式说明。

| 评测 | 结果 | 统计范围 |
| --- | --- | --- |
| LeetCode Hot100 算法题 | 本地测试 40/40，213/213 用例 | 30 道 Medium、10 道 Hard；历史 TypeScript 版本，两组互补复测汇总 |
| C++17 算法链路 | 本地测试 10/10，57/57 用例 | 固定题单前 10 道 Medium；使用官方函数／类模板，尚非完整 40 题 C++ 重测 |
| LeetCode 线上提交 | 抽取 10 题，全部 Accepted | 项目作者反馈的人工提交结果；仓库未归档逐题提交链接或判题凭证 |
| SWE-bench Verified 选题 | 累计解决 18/20 | 非 Django 的固定小规模选题，包含不同版本和重试，以官方 Harness 判分为准 |
| SWE-bench 已通过子集重测 | 13/13 官方通过，14/14 目标测试、2086/2086 回归测试通过 | 提交 `747a91c` 独立重测；12/13 正常完成任务，Flask-5014 停在 verifying |
| 新增 SWE-bench 五题 | 官方通过 4/5，目标测试 5/6、回归测试 460/460 | 固定未测题单，每题一次；3/5 正常完成任务 |
| 三类故障恢复 | 状态保留 15/15，代码验收 15/15，完整交付 12/15 | 3 道 C++、2 道 SWE-bench；崩溃 5/5、MCP 重启 3/5、API 中断 4/5 完整完成 |

SWE-bench 的补丁通过与 Agent 完整交付分别统计。Seaborn-3069 最近一次官方验收通过，但超时停在 verifying；Pylint-4970、SymPy-11618 仍未解决。上述选题结果不能视为完整 500 题基准成绩或统一版本的首次尝试通过率。任务恢复评测已完成 5 次合格的无故障对照与 15 次故障运行，每类故障各 5 次；不是每类 10 次。进程崩溃组包含文件 Hash 核查及脚本模拟确认，MCP 组使用只读测试服务。

- [评测集与结果索引](packages/evals/results/README.md)
- [算法 40 题结果总览](packages/evals/results/task-agent/current-full-20261201/overview.md)
- [C++ 10 题试跑](packages/evals/results/task-agent/cpp-pilot10-20261201/report.md)
- [SWE-bench 13 题重测](packages/evals/results/swebench-verified/passed13-retest-20261202/report.md)
- [SWE-bench 当前 20 题汇总](packages/evals/results/swebench-verified/latest20.md)
- [任务恢复评测报告](packages/evals/results/recovery/five-tasks-20261202/report.md)
- [恢复评测运行说明](packages/evals/src/recovery/README.md)
- [Seaborn 单题重测](packages/evals/results/swebench-verified/replan-seaborn-20261202/notes.md)

## 目录与开发

| 目录 | 内容 |
| --- | --- |
| `packages/coding-agent` | CLI、任务运行时、权限、恢复、记忆和 Trace |
| `packages/agent`、`packages/ai` | Pi Agent Loop 与模型接口 |
| `packages/mcp` | MCP 基础设施 |
| `packages/evals/src/task-agent` | 算法、工具选择与故障模拟评测代码 |
| `packages/evals/src/swebench` | SWE-bench 推理、隔离与结果汇总 |
| `packages/evals/fixtures` | 固定评测集、题面、模板、版本及来源信息 |
| `packages/evals/results` | 已归档的评测报告和文本过程证据 |

```powershell
npm run check
# 从 packages/coding-agent 运行针对性回归测试
node ../../node_modules/vitest/dist/cli.js --run test/task-plan.test.ts test/suite/task-runtime.test.ts test/suite/task-intent.test.ts
```

真实模型评测需要费用。算法评测另需 GCC／Clang C++17；SWE-bench 需要 Docker Linux 引擎及独立的官方 Harness Python 环境。运行说明见 [评测文档](packages/evals/README.md) 与 [SWE-bench 数据说明](packages/evals/fixtures/swebench-verified/README.md)。

## 贡献者

- [glduso](https://github.com/glduso)：项目目标与方案决策、开发组织、评测与验收。
- **OpenAI Codex（AI 开发助手）**：协助代码实现、问题排查、回归测试、评测执行和文档整理。

## 来源与许可证

本项目基于 Pi 改造，保留上游的 monorepo 与相关软件包。Pi 原有使用说明见 [coding-agent 文档](packages/coding-agent/README.md)，上游项目见 [earendil-works/pi](https://github.com/earendil-works/pi)。任务机制参考 DeepSeek Harness 的设计思路，并适配 Pi 的现有机制。

项目代码遵循 [MIT License](LICENSE)。评测数据和被测开源项目保留各自的来源与许可，不因本仓库代码许可证而改变。
