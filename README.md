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

接入真实 DeepSeek API，按力扣算法题、SWE-bench Verified 仓库修复和任务恢复三类汇总。

| 评测类别 | 规模与方式 | 汇总结果 |
| --- | --- | --- |
| 力扣算法题 | Hot100 中 30 道 Medium、10 道 Hard；使用 C++17 官方函数／类入口；另有历史人工抽取 10 题线上提交反馈 | C++ 本地 **40/40** 通过，**213/213** 用例通过，完整任务结束 **40/40**；历史线上提交 **10/10 Accepted** |
| SWE-bench Verified | 20 道非 Django 的真实仓库修复任务，使用官方 Harness 判分 | 累计解决 **18/20**；Pylint-4970、SymPy-11618 未解决 |
| 任务恢复 | 3 道 C++、2 道 SWE-bench 任务先通过无故障对照，再分别注入进程崩溃、MCP 重启、API 中断，共 15 次 | 状态保留 **15/15**，代码验收 **15/15**，完整任务交付 **12/15**；三类故障分别完整通过 **5/5、3/5、4/5** |

统计范围：

- **力扣**：C++17 的 40 题由两个互补批次汇总：原 10 题（57/57 用例）与剩余 30 题（156/156 用例），不是当前版本统一重跑。每题均由真实 Agent 生成代码并按官方函数／类签名编译验收，原 TypeScript 记录保留。本地有限用例不等于官方 AC；本轮没有线上提交。历史线上 10 题 Accepted 为项目作者反馈，仓库未归档逐题提交凭证。
- **SWE-bench**：18/20 是跨版本及历史重测的累计选题结果，不代表完整 500 题基准或统一版本首次通过率。官方补丁通过与 Agent 正常结束任务分别记录。
- **恢复**：5 次正式无故障对照全部合格，每类故障各注入 5 次。崩溃组包含文件 Hash 核查及脚本模拟用户确认；MCP 使用只读测试服务。资格筛选、未完成任务和完整过程记录均保留。

[力扣详细结果](packages/evals/results/task-agent/cpp-current40-20261202/report.md) · [SWE-bench 汇总](packages/evals/results/swebench-verified/latest20.md) · [恢复评测报告](packages/evals/results/recovery/five-tasks-20261202/report.md) · [评测集与结果索引](packages/evals/results/README.md)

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
