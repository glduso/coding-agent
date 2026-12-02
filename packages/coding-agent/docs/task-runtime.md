# Plan-and-Execute 使用说明

这一层复用 Pi 的 Agent Loop、Session、Skill 加载和终端界面。计划项属于业务任务，和 Harness 中“一次模型调用及其工具执行”的 step 分开记录。

## 启动

在需要修改的项目目录中执行本仓库的启动脚本：

```powershell
& 'D:\AI智能体开发\实习项目\项目7\pi-main\task-agent.ps1'
```

也可以从 `pi-main` 中运行 `./task-agent.ps1`。启动时使用 Pi 已配置的 DeepSeek 模型和凭据；`--model <模型ID>` 可以指定模型。没有凭据时使用 Pi 原有登录/配置流程。本实现的测试使用 faux provider，没有调用真实 DeepSeek。

### Windows 执行策略拦截启动脚本

若提示“在此系统上禁止运行脚本”，并带有 `PSSecurityException` 或 `UnauthorizedAccess`，可先切换到本仓库根目录，然后直接使用 Node 启动，无需更改 PowerShell 执行策略：

```powershell
cd 'D:\AI智能体开发\实习项目\项目7\pi-main'
node --import ./packages/coding-agent/src/experimental/source-resolver.ts ./packages/coding-agent/src/task-cli.ts --project 'D:\实习项目'
```

仓库位置和 `--project` 指定的现有项目目录按实际情况替换。该命令调用与 `task-agent.ps1` 相同的入口，使用同样的 DeepSeek 凭据；`--model`、`--continue`、`--session` 等参数同样可用。首次安装依赖可执行 `npm.cmd ci --ignore-scripts`，避免 `npm.ps1` 被同一策略拦截。

也可以仅对当前 PowerShell 窗口临时允许脚本，再使用原启动命令：

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
./task-agent.ps1 --project 'D:\实习项目'
```

此设置随当前终端关闭而失效，不永久修改用户或系统策略；组织组策略可能覆盖它。详见 [Microsoft 执行策略说明](https://learn.microsoft.com/zh-cn/powershell/module/microsoft.powershell.core/about/about_execution_policies)。

恢复某个会话：

```powershell
./task-agent.ps1 --session 'D:\path\to\session.jsonl'
```

会话切换、新会话和 fork 继续使用 Pi 原有终端操作，任务扩展会为新 SessionManager 重新装配。恢复只还原进度和核查文件，执行需要用户提交 `/task resume`。

## 第 7 部分：Project–Session 管理

Project 是启动目录或 `--project` 显式选定的现有目录。子目录不会自动归并到 Git 根目录；路径归一及 Windows 大小写比较沿用 Pi，符号链接别名不额外合并。每个项目可以创建多个独立 Session，消息、任务计划和批准状态保存在各自 JSONL 中。

```powershell
# 为指定项目新建独立会话
./task-agent.ps1 --project 'D:\repo'
# 只读查询项目和项目内会话，无需模型或凭据
./task-agent.ps1 --list-projects
./task-agent.ps1 --project 'D:\repo' --list-sessions
# 继续项目内最近的会话，或按完整 ID 恢复已有会话
./task-agent.ps1 --project 'D:\repo' --continue
./task-agent.ps1 --project 'D:\repo' --session-id '<完整ID>'
```

项目关联以原生会话头 `cwd` 为准，不以存储文件夹名为准；即使两个路径编码成同一个存储目录、或使用共享会话目录，也会精确筛选。`--continue` 按 Pi 会话列表的对话活动时间选择最近项，项目无历史时新建；完整 ID 未找到或在该项目中存在多份副本时明确报错，不自动创建或打开其他项目。

`--project` 与 `--session <文件>` 同用时要求文件属于该项目。单独使用 `--session <文件>` 保留原有行为，采用文件记录的工作目录。运行中的 `/new`、`/resume` 和 fork 继续使用 Pi 原生入口；在全部会话视图中可以主动跨项目恢复，运行时按目标 cwd 重建设置、工具和任务扩展，不复用旧项目的上下文。`--project` 是启动选择，不是禁止用户切换项目的锁。

SDK 可使用导出的 `ProjectSessionManager(directory, sessionDir?)` 创建、查询、按文件/完整 ID 打开及继续会话；返回的仍是 Pi 的 `SessionManager`，执行需通过现有 Runtime 取得写入权。`listProjects(sessionDir?)` 从已有日志派生项目名、目录、会话数和活动时间。无持久会话的空目录不进入历史项目列表，缺失目录的历史仍可列出但不能作为有效新项目打开。

查询复用 Pi 的 `listAll()` 流式扫描，不修复、不迁移写回日志，也不创建空存储目录。默认发现当前 Pi 配置目录下的会话；SDK 指定自定义 sessionDir 时扫描该目录的 JSONL，不递归发现任意外部目录。CLI 会话列表只打印元数据，不打印正文。本阶段没有增加项目数据库、独立索引或改变 Pi 日志格式。

## 一个完整任务

1. 输入 Coding 请求。Agent 只能使用 `read`、`grep`、`find`、`ls` 探索。
2. Agent 调用 `submit_plan`，提交标题、计划项、每项的 `doneWhen` 验收条件，以及非空 `checks` 必需检查列表。检查记录唯一 `id`、`title`、`executable` 和 `args`，审批界面完整展示这些命令。
3. 终端展示计划，用户批准、修改、取消或继续等待。也可以输入 `/task approve 1` 批准显示的版本。
4. Agent 调用 `start_plan_item`，使用 Pi 原生 `write` / `edit` 修改文件，并通过 `complete_plan_item` 引用实际工具结果。该工具必须提供非空 `assessment`，说明证据实际覆盖的行为、测试范围及如何满足 `doneWhen`；说明随任务事件保存，重开会话及 `read_task_state` 可查询。
5. 所有计划项完成后，Agent 必须通过 `run_check` 执行真实验证命令；用户确认具体命令后执行，使用 `checkId` 引用批准的检查定义，命令和参数须完全一致。全部必需检查都在最后一次变更之后成功，且最新最终检查通过，才允许 `finish_task`。不带 `checkId` 的调用作为临时诊断，不能替代必需检查。
6. 最终回复应说明改动、验证结果和剩余限制。模型说“完成”、出现 `[DONE]`、低层 `agent_end` 都不会改变任务完成状态。

修复任务优先通过真实用户入口复现问题，再验证修复及适用的边界、显式配置和行为组合。测试预期应依据需求、文档或既有契约，说明具体依据并将尚未确认的语义判断标为推断，不能仅根据当前实现输出编写断言。对于禁用功能，应分别核对计算、诊断消息和汇总输出。修改公共路径后尽早运行相关既有回归，避免只扩展新测试。完成前对照原始请求及各项验收说明核对实际验证范围；环境阻塞导致需要缩小验收范围时，保留未完成状态，使用现有计划修订与批准流程。总结分别说明已实际验证、推断成立及尚未验证的部分。

`assessment` 是模型提交的验收说明，运行时强制要求工具调用携带说明并校验证据来源，但不自动判断自然语言说明是否真实覆盖需求。历史事件缺少该字段仍可重放；SDK 的 `completeItem` 可传入第三个参数保存说明。精简任务上下文保留说明摘要，完整文本由 `read_task_state` 返回。

必需检查结果按 ID 独立保存，包含调用 ID、退出结果及开始时的变更位置。文件操作、未知命令、临时诊断和人工副作用核查会使旧结果失效；按批准定义顺序执行的必需检查不会互相失效。失败检查不能被另一项成功检查覆盖，缩小选择器需要修订并批准计划。必需命令按验证用途使用，运行时不能证明任意命令不会修改未跟踪的源文件，也不自动判断测试覆盖的语义。旧计划没有 `checks` 时按原合同重放，新的 `submit_plan` 工具强制要求非空列表。

执行任务时，在近期 20 个工具结果内，相同路径、范围和内容的成功 `read` 达到 3 次会提示改变调查方式；达到 6 次停止本次自动运行，保留任务进度，记录 `harness.progress.v1`。新的内容或范围不计为重复；文件操作和验证会重置观察窗口。显式新请求、会话分支切换也重置窗口，可以使用已有 `/task resume` 继续。这是对固定读取循环的干预，不是通用语义进展判定器。

SWE-bench 评测每次模型请求可见已用和剩余工具预算，达到 80% 提示优先处理已知失败与必需回归，到达上限即中止。预算耗尽或重复读取停止后，不再发送自动“继续”请求；`agent-result.json` 记录 `stopReason`，未通过验收的任务保留原阶段。

模型可在 `executing` 或 `verifying` 阶段通过 `submit_plan` 提交新版本，例如最终验证失败后补充修复步骤。提交后立即进入 `awaiting_approval`、撤销旧批准，重置计划项进度和检查结果；旧文件修改与历史证据仍保留在 Session 中。新版本获批前不得写入、执行任务检查或结束任务，旧版本批准不能用于新计划；重新批准后仍须取得新证据并完成必需检查。

用户明确修改计划或范围的请求也会撤销批准，等待重新提交计划。普通提问和讨论保留原计划、批准版本和执行进度；自然语言中的“继续”不能代替版本审批。

## 请求意图与执行边界

每条实际交付给 Agent 的用户消息，先通过 Pi 当前配置的模型、凭据和 provider 做一次结构化意图判断。判断使用最近的对话和当前任务，支持“你来进行”等需要上下文的表达；没有另建 Agent Loop，也不依赖关键词直接授权写入。

| 请求 | 行为 |
| --- | --- |
| 明确实现、修复、修改代码 | 没有活动任务时创建任务，先探索和提交计划 |
| 明确调整当前计划或范围 | 撤销原批准，重新提交版本化计划 |
| 明确继续当前任务 | 保留进度；已批准才能执行，待批准的计划仍等待审批 |
| 讨论方案、解释代码或计划、代码审查、排查原因、普通交流 | 只开放读取工具，不创建或修改任务，也不自动继续执行 |
| 只运行测试、lint、构建等验证 | 开放读取工具和 `run_check`，单独记录验证事件，不创建任务或推进原计划 |
| 意图不明确、分类失败、活动任务期间提出另一项修改 | 保持只读，先澄清 |

例如，等待审批时问“为什么采用这个方案”会得到解释，原计划版本保持不变；说“把第二步换成集成测试”才会重新规划。执行中插入的问题，在 Pi 交付该消息后切换到只读讨论，保留已记录的进度；后续明确要求继续，或使用 `/task resume`，才恢复执行。已经开始的工具操作由 Pi 原有调度完成，不回滚。

意图判断每次会额外调用当前模型，结果通过 TypeBox 校验。无模型、异常、无效输出或不确定结果都进入澄清；模型分类仍可能误判。写入工具和计划状态转换同时受运行时权限检查约束，版本审批仍由用户界面或命令完成。

## 用户命令

| 命令 | 行为 |
| --- | --- |
| `/task show` | 查看阶段、计划版本、计划项和待核查文件 |
| `/task approve <版本>` | 批准对应版本并开始执行 |
| `/task revise <要求>` | 撤销原批准，重新规划 |
| `/task cancel` | 中断当前运行，等待在途操作结束后记录取消，不回滚文件 |
| `/task resume` | 核查恢复状态后，继续已批准的任务 |
| `/task resolve <操作ID>` | 人工检查文件后，接受当前字节内容作为新基线 |
| `/task resolve-call <调用ID>` | 人工检查未知命令副作用后，确认可继续 |

`resolve` 不表示原操作成功。发生冲突的旧写入不能直接作为计划项完成证据，需要重新读取、修改或验证。`resolve-call` 同时支持没有独立 Pi toolResult 的中断嵌套调用；人工核查不会替它生成成功证据。

## 文件副作用核查

包装工具保留 Pi 的参数处理、编辑算法、文件队列和展示逻辑。实际写入前记录路径、工具调用 ID、原始 Hash 和预期 Hash，并 Flush；写入后同步文件，再记录结果。

恢复时只检查每个路径的最后一次记录：

| 当前文件 Hash | 判定 |
| --- | --- |
| 等于预期 Hash | 修改已发生，避免再次执行 |
| 等于写入前 Hash | 修改未发生，可以重新考虑该操作 |
| 其他内容或读取失败 | 保留冲突或错误，阻止继续产生副作用，等待核查 |

已记录成功的文件在恢复时或下一次有副作用的工具调用前发生变化，也会使旧验证失效。文件不存在用 `null` 表示；Hash 按原始字节计算，包括 BOM 和换行符。

## 事件与接口

`TaskPlanController` 将任务事件写入 Session JSONL 的 `harness.task.v1` custom entry，调用 `flush()` 后返回。任务、计划版本、批准、计划项进度、文件意图、核查结论和验证退出状态都从当前分支派生。任务快照按需注入模型上下文，因此压缩不会删除权威进度。

意图判断另存为 `harness.intent.v1`；单独验证使用 `harness.verification.v1`，记录开始和结束。工具权限、派发和收尾记录在 `harness.tool.v1`。会话恢复后保留任务状态，但不会从旧意图或旧的单次工具批准自动恢复执行权限，需要新的明确请求。见[统一工具权限与执行层](tool-permissions.md)。

SDK 集成时，向资源加载器注册 `createTaskRuntimeExtension(sessionManager)`，并将同一个 manager 传给 Pi。切换 Session 时重新创建扩展；不要把它绑定到旧 manager。命令与事件重放共享状态转换校验，损坏的任务记录在装配入口被拒绝；不能凭一条形状合法的 completed 记录跳过批准、计划项证据和最终检查。

## 第 6 部分：现有命令能力的接入与补缺

通用命令继续使用 Pi 原生 bash / powershell，任务验证使用现有 `run_check`。两条路径均经过第 5 部分的权限与派发日志；没有新增命令工具、后台 Job 服务或命令白名单。

本次只修正 `run_check`：复用 Pi 的 `killProcessTree`、子进程跟踪和 `waitForChildProcess`，取消和超时请求终止进程树后等待退出，再记录检查结果及工具收尾。超时或取消不因退出码为 0 而被判为成功；stdout/stderr 分别流式解码 UTF-8，复用 Pi 的 `OutputAccumulator` 保留有界尾部（32,000 字节或默认行数上限）；截断时保存完整临时日志并返回路径，失败输出补充退出码、取消或超时原因。完整日志的外部读取沿用现有权限确认；临时文件可能被系统清理。

中断恢复沿用现有 UNKNOWN / pending dispatch 核查门禁，不自动重跑旧命令。核查后只允许新的、重新授权的调用；已有文件副作用不会自动回滚。后台任务与跨进程重连按实际需求另行考虑；本阶段不改变 fork 来源与跨原分支核查的既有范围。

验收测试：`test/task-check.test.ts` 和 `test/suite/task-commands.test.ts`。包含真实 bash / PowerShell、结构化参数原样传递、真实命令及子进程取消、模拟超时后退出码 0、输出截断/解码、检查失败记录和恢复门禁。模型使用 faux provider。

## 第 8 部分：Context Management

继续使用 Pi 的 Session Projection、Token 估算、自动摘要压缩、手动 `/compact` 和上下文溢出重试。没有增加第二套 Context Manager、Tokenizer 或摘要模型；压缩阈值和保留最近消息的配置继续由 Pi 管理。

任务扩展在每次模型请求前，通过 Pi 的 `context` hook 生成临时视图：

- 最近三个 assistant 响应及后续工具结果保持完整。更早的成功纯文本工具结果，超过 8,000 个 UTF-16 单位时，保留头尾各 2,000 个单位及裁剪提示。复用 Pi 的 Unicode 安全切片；工具调用、调用 ID、状态、消息顺序保持不变。
- 错误、UNKNOWN / NOT_STARTED 恢复提示、含图片的结果，以及存在失败或未完成嵌套调用的结果保持完整。短结果不裁剪。
- 每次重新从当前分支事件生成任务快照：原始请求、阶段、计划版本、批准版本、所有计划项状态及验收条件概览、证据数、最终验证是否已失效、待核查文件和中断调用。文件冲突不再被标为 `Recovery: ready`；不再反复注入全部历史 Hash。
- 快照限制长文本长度、展示前十个待核查文件/调用并保留总数。只读 `read_task_state` 随时提供完整请求、计划、验收条件、证据 ID、文件恢复记录和待核查调用；讨论、澄清和等待审批期间均可调用。它不授予批准、不推进任务。意图分类也复用精简任务快照，避免携带全部历史证据。

裁剪和 `task-context` 快照只影响本次模型请求，不追加 context edit，不修改原始消息或 Session JSONL。完整工具结果仍在日志中。快照经过 Pi 原有 custom-message 转换发送给模型；重开会话、切换分支及摘要压缩后都按当前分支重新生成，不采信摘要中的批准或完成断言。执行权限仍由第 5 部分的门禁决定。

Pi 的自动压缩阈值在临时 `context` hook 之前，按 canonical projection 检查。因此本次裁剪能缩短实际请求，但不会推迟原生压缩，也不会把 Token 使用显示改成临时视图的精确值。摘要压缩仍读取原投影，临时任务快照不会污染持久摘要。图片、错误和最近输出仍可能很大，此时继续使用 Pi 原有压缩和溢出处理。

验收测试：`test/task-context.test.ts`、`test/suite/task-context.test.ts`。覆盖只裁剪模型视图、头尾及 Unicode 完整性、保留最近结果/错误/恢复提示/图片、原始日志完整、任务快照大小控制、压缩及重开后批准/进度保留、讨论期间只读、文件冲突和未知嵌套调用提示。模型全部使用 faux provider。

## 第 9 部分：Skill System

复用 Pi 的 Skill 发现、描述提示、按需读取、`/skill:name <请求>` 和 `/reload`。已发现 Skill bundle 内的只读资源无需逐次确认；目录外读取、脚本执行和写入继续走现有权限。显式展开的流程正文与用户请求分开判断，加载 Skill 不等于批准计划。只输入 Skill 名称时先澄清具体目标。

固定版本 Harness 差异、使用示例和权限边界见[Skill System 核对与接入](task-skills.md)。

## 第 10 部分：MCP 任务调用

复用 Pi 的 MCP 连接、工具注册、`tool_search`、codemode 和资源入口。普通 MCP 工具在已批准任务中逐次确认调用；讨论、解释和规划期间可以逐次确认查询 MCP Resources，本地工具搜索自动允许。任务同步保留执行中已加载的 deferred 工具，嵌套调用继续独立授权和记录。

配置、SDK 装配、调用边界及验证见[MCP 任务调用](task-mcp.md)。

## 第 11 部分：项目 Memory System

同项目跨 Session 共享确认后的长期事实，复用 MCP Reference Memory 的实体／观察及文本检索方式。`memory_search`、`memory_read` 自动允许，`memory_write` 的新增、替换和删除逐次确认，不自动保存普通对话。每次请求只注入有限索引，完整记录按需读取，记忆不能批准任务或替代验证。

复用来源、参数、存储与并发边界见[项目 Memory System](task-memory.md)。

## 当前范围

- 同一会话通过内核租约保证一个写入者；历史读者不需要租约。独立 SDK 使用方需要 Flush/Close，完整运行时在退出和会话替换时释放。见[持久化基础](persistence-foundation.md)。
- 已接入统一 ToolExecutor；内置、扩展、SDK 和嵌套工具经过同一最终权限入口。任务执行阶段可调用其他已注册工具，bash/powershell/MCP/codemode 等保守视为 unknown，每次精确参数确认；无确认界面则拒绝。MCP 连接和 Skill 加载沿用 Pi。
- `run_check` 是真实子进程：`shell: false`，工作目录固定，两分钟超时后请求终止进程树并等待退出，返回有界尾部输出；超限时保存完整日志并提供路径。Windows 的 `.cmd` 文件不能作为直接可执行文件，使用 `node.exe` 加对应 CLI 脚本参数。
- 验证命令本身可以产生副作用，不属于操作系统沙箱；普通退出码为 0 也不能自动证明语义正确，模型仍需选择与验收条件对应的测试。
- 独立 verify 不推进计划或改变批准，但执行命令会使活动任务之前的最终验证失效。外部工具的成功结果可作为计划项证据，仍需重新运行最终检查。
- 文件 Hash 核查覆盖包装的 `write` / `edit`，不自动判断任意命令或外部服务是否成功。未知的命令结果需要人工检查；不盲目重放。
- 工作区检查覆盖路径和符号链接，不能代替操作系统级隔离，也不消除外部进程并发修改文件的全部竞争条件。

## 验证

从 `packages/coding-agent` 运行：

```powershell
node ../../node_modules/vitest/dist/cli.js --run test/task-plan.test.ts test/suite/task-runtime.test.ts test/suite/task-intent.test.ts
```

测试覆盖意图路由、讨论期间的写入拦截、侧边提问保留进度、重新规划、独立验证、分类异常，以及版本审批、原生文件修改、真实检查命令、终端审批回调、持久化恢复、文件冲突、分支隔离、取消和证据拒绝。分类调用使用 faux provider 验证协议与上下文，不代表真实模型的分类准确率。Windows 受限环境可能需要为 `realpath` 和子进程执行提供正常权限。
