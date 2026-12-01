# 第 5 部分：统一工具权限与执行层

本阶段保留 Pi 的工具注册表、Agent Loop、工具队列、参数兼容处理、结果渲染和 MCP 连接。新增的最终派发入口包装同一注册表中的内置工具、扩展工具、SDK 工具，以及 `ctx.executeTool()` 到达的工具；没有建立另一套 Registry 或 Agent Loop。

## 实际调用链

```text
Pi 解析和校验参数
  → 原有 tool_call 钩子（动态加载、参数修改、拦截）
  → ToolExecutor 再次校验并复制最终参数
  → tool_permission 策略与单次确认
  → 所有最终 guard 复查当前任务和授权条件
  → 核对工具定义仍是本次准备的定义
  → 持久化 decision、dispatch；根调用持久化 tool/call
  → 执行 Pi 原工具
  → 持久化 settled
  → Pi 原有 tool_result 钩子和消息持久化
```

最终策略收到独立参数副本，修改它不能改变实际执行参数。普通钩子保留旧参数引用、并在审批等待时继续修改，也不能改变本次已经捕获的执行参数。审批展示的是最终参数、工具来源、调用 ID 和工作区；文件读取还展示实际路径。授权只属于当前调用，不缓存到下一次调用，也不从历史 allowed 记录恢复。

最终策略异常、拒绝、取消、任务变化、工具定义替换或持久化失败都会停止派发。拒绝不能被后续 allow 覆盖；后续策略也不能把已有副作用分类降低为只读。已经开始的工具仍沿用 Pi 的取消和等待行为，不通过 Promise.race 丢弃运行中的操作。

Pi 的 `tool_execution_start` 是调度/UI 事件，会先于权限检查；判断副作用是否可能派发应读取持久化 dispatch，而不是把该 UI 事件当作外部操作已执行的证明。

## 任务入口默认策略

| 工具或请求 | 行为 |
| --- | --- |
| Pi 内置 read / grep / find / ls，目标位于工作区 | 自动读取；检查实际工具 cwd、路径归一和 realpath |
| 上述工具读取工作区外文件或符号链接目标 | 每次精确参数确认；没有确认界面则拒绝；等待期间目标改变则拒绝 |
| 任务自己的 write / edit | 当前意图允许执行、计划版本已批准、计划项正在运行且文件核查通过；沿用原生算法和 Hash 意图记录 |
| 提交计划、开始/完成计划项、完成任务 | 检查当前意图与任务转换；模型不能自行批准计划 |
| run_check | 任务执行或独立 verify 意图；对具体 executable / args 单次确认，再运行原有 shell:false 验证器 |
| 原生 builtin:tool-search 的 tool_search | 本地元数据搜索自动允许，记录为 read；不授予匹配工具的执行权限 |
| 原生 builtin:mcp 的资源列表、模板列表、资源读取 | 第 10 部分允许讨论、规划等阶段逐次确认使用，记录为 read；无确认 UI 则拒绝 |
| 任务自己的 memory_search / memory_read | 自动读取当前项目长期记忆；记忆内容不授予执行权限 |
| 任务自己的 memory_write | 独立于代码计划，新增／替换／删除每次确认，记录为 write；无 UI 则拒绝，受 pending dispatch 核查门禁约束 |
| bash、powershell、任意其他扩展/SDK/MCP/codemode 工具 | 保守分类为 unknown；已批准任务允许执行时，每次具体调用确认；执行阶段需先开始计划项 |
| 讨论、解释、审查、诊断、普通交流、澄清 | 仅允许上述读取；不能通过激活工具、伪装名字或嵌套调用获得副作用权限 |

任务自己的可信能力绑定注册的定义对象；Pi 原生读取、元数据搜索及资源适配器还核对宿主装配的 builtin 来源。普通扩展伪装工具名不能继承对应权限。MCP 的 `readOnlyHint` 等注解只是服务器声明，不作为自动授权依据。

父工具的批准不批准子工具。codemode 或其他工具通过 `ctx.executeTool()` 调用 deferred 工具时，每个子调用重新校验、审批并记录 parentToolCallId。Pi 原有隐藏、可调用和当前声明限制继续生效。任务执行阶段可使用已注册的其他直接工具；deferred 工具仍通过 Pi 的搜索/加载或嵌套调用到达。

## 持久化与恢复

`harness.tool.v1` custom entry 保存五类事实：

- decision：独立 attemptId、callId、父调用、工具来源、最终输入、副作用分类和放行/拒绝。
- dispatch：在原工具入口之前 Flush，表示操作可能已执行。
- settled：工具入口返回或抛错后的状态；不复制工具输出，输出仍由 Pi 保存。
- reviewed：人工核查一个没有 settled 的派发结果；不声称原调用成功。
- result_reviewed：人工核查 Pi 合成的不确定结果，包括工具已 settled、但原生结果未落盘的情况，以及 fork 中需要复核的 NOT_STARTED；不依赖存在活动代码任务。

正常读取、控制转换和有副作用操作分别记录为 read、control、write/execute/unknown。日志重放检查记录版本、形状、身份和转换配对；损坏记录在任务宿主装配时拒绝，避免扩展加载隔离错误后丢失门禁。

重启后的 pending dispatch 不重放工具。存在未完成的有副作用调用时，阻止后续副作用，先由用户核查并执行 `/task resolve-call <调用ID>`；嵌套调用没有独立 Pi toolResult，也受此门禁约束。正在运行的父调用不会错误阻挡自己的子调用。普通中断中，原生 write/edit 已由文件 Hash 确认的效果可以沿用已有核查结果；fork 专属的复核要求不能由自动文件对账豁免，因为原分支仍可能稍后执行。

任何 write/execute/unknown 派发都会使之前的最终验证失效，包括未知外部工具和单独请求的验证命令。任务计划、批准和计划项进度保持原样，但需要重新执行最终检查。成功外部工具的已记录结果可以作为计划项证据；它不替代 finish_task 要求的最终检查。

## 适配来源和范围

实现顺序适配固定版 DeepSeek Harness 的 [ToolExecutionPipeline](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/tools/src/pipeline.ts)：参数快照、策略/审批、最终 guard、定义一致性、派发及收尾。Pi 的 [runToolCall](../../agent/src/agent-loop.ts)、Session 及扩展机制继续承担调度和消息持久化。Harness 的 [MIT 许可](licenses/deepseek-harness.txt) 已随项目保留。本阶段没有新增 npm 依赖。

此层是应用权限策略，不是操作系统沙箱。扩展是受信任的宿主代码；直接调用 Node 文件/进程接口、`pi.exec()`、用户手动 `!` 命令、直接调用某个 ToolDefinition.execute，以及独立模型请求，不属于这条模型工具管线。任意命令和远程工具的文件变更不自动获得 write/edit 的 Hash 快照保证。路径复查也不能消除外部进程在检查后替换文件的全部竞争。

第 6 部分按简化后的范围完成现有 bash/powershell/run_check 的接入核对与取消、超时补缺，见[任务运行说明](task-runtime.md#第-6-部分现有命令能力的接入与补缺)。第 10 部分已补齐[MCP 工具与 Resources 的任务接入](task-mcp.md)。2026-11-30 已补齐[选中 leaf 持久化及 fork 来源与副作用复核](execution-persistence.md#branch-selection-and-fork-effects)。命令白名单、新通用命令工具和后台 Job/重连不属于本轮必做范围。

## 验证

从 packages/coding-agent 运行定向测试：

```powershell
node ../../node_modules/vitest/dist/cli.js --run test/tool-executor.test.ts test/tool-journal.test.ts test/tool-recovery.test.ts test/suite/task-tools.test.ts test/suite/task-runtime.test.ts test/suite/task-intent.test.ts test/task-plan.test.ts test/task-replay.test.ts
```

测试使用 faux provider，覆盖最终参数修改、快照隔离、单次授权、无界面拒绝、取消、任务/工具/符号链接审批竞态、嵌套权限、MCP 提示不被信任、落盘失败阻止副作用、日志非法转换、核查与验证失效；真实本地验证命令不调用在线模型。

本机 Windows 定向回归共 15 个文件、111 项通过，包含 Pi 原有工具生命周期回归。真实子进程测试在嵌套工具产生文件副作用后强杀进程，重开后父、子调用分别要求核查，恢复不重跑工具。`npm run check` 通过；未运行在线模型、完整测试套件或 POSIX 实机验证。
