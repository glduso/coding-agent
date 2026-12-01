# Session、Event Log 与 Recovery：固定版本 Harness 对照

审计日期：2026-11-29。参考版本固定为 `deepseek-ai/deepseek-harness@841f76d3c51966375ebed9b25512ebce4ac02079`。本文件区分参考实现、Pi 已有适配和后续建议；“对齐”指行为语义，不要求引入 Harness 依赖或重写 Pi 会话树。此次研究只修改文档。

## 第 4 部分实施后的状态

下文对照和 R1–R4 是第 3 部分实施前的审计快照，保留以供追溯。第 4 部分现已实现：内核写入租约、200ms 缓冲与 Flush、失败保留批次/回滚/停止 writer、新文件发布、只读加载与恢复分离、旧快照拒绝、日志结构及任务转换校验。实现、适配来源、依赖及测试说明见[持久化基础](persistence-foundation.md)。

R2 的双写入者和旧快照问题已补齐；R4 的非法完成事件已拒绝。第 4 部分没有新增第二套 seq、完整 surface 系统或后台任务重连。

2026-11-30 已补齐 R1 和 R3：分支选择使用同一 JSONL 的文件级 leaf 记录并立即 Flush；新会话 fork 保存来源与继承切点，同文件分支选择保留来源。恢复区分 forked/interrupted，未证明只读的 fork NOT_STARTED 进入现有人工复核门禁。覆盖来源文件删除、原分支随后执行、修复批次各前缀、复核后重开与实际 SIGKILL。实现和边界见[分支选择与 fork 恢复](execution-persistence.md#branch-selection-and-fork-effects)、`test/session-branch-recovery.test.ts`、`test/suite/task-recovery.test.ts`。下文表格中的“当前”指原审计快照，不代表本次实现后的状态。

## 结论

Pi 第一阶段已经实现关键执行语义：把工具开始记录持久化后再执行；把未记录结果分成 `TOOL_NOT_STARTED` 与 `TOOL_OUTCOME_UNKNOWN`；恢复时追加缺失结果和生命周期结束记录，恢复本身不执行工具。它是 Harness 执行语义在 Pi 树状 JSONL 上的适配，尚不能称为完整 Harness Session/Persistence/Runtime 的复刻。

固定版本 Harness 的恢复也是**追加合成错误结果**，不是删掉 assistant 的待执行 tool-call，也不是改写原始 assistant 内容。原始事件保留；模型上下文是日志的投影，二者不等同。代码见 [repair.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/repair.ts)、[Session.deriveMessages](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/index.ts#L761-L799)。

## 参考实现的确切边界

| 关注点 | Harness 固定版本行为 | Pi 当前适配与含义 |
| --- | --- | --- |
| 事件顺序 | 单 Session 平坦日志，零起始连续 seq；下一 seq 恒等于 log.length。回放验证序列连续性 | 使用原生 id/parentId 的当前分支，不增加第二套 seq；语义相近但数据模型不同 |
| 事件词汇 | 核心包含 turn/start、turn/end、step/start、step/end、user/message、developer/message、system/message、assistant/message、assistant/attempt、tool/call、tool/result、request/header、request/context、session/end-seed | harness.execution.v1 只追加 turn/step 边界和 tool/call；assistant/toolResult 继续存为原生 Pi 消息 |
| 模型上下文 | surfaceOp 显式 append/replace 控制消息成员和替换；sourceEventSeqs 表示来源；deriveMessages 按 surface.nodes 投影，边界和原始 chunk 不入上下文 | 使用 Pi 原生 buildSessionContext、compaction/context editing；执行恢复回放原始分支，避免把压缩后上下文当完整执行历史 |
| 日志对象 | append 对输入做 JSON 快照，事件深冻结；派生数组是新数组，共享消息深冻结 | Pi 条目引用的可变性需要单独审查，不能把 Harness 的不可变保证自动赋给 Pi |
| 存储提交 | Session.append 是内存提交并通知观察者，观察者失败被记录和隔离；不是 durable acknowledgement | Pi 原生同步 append 与显式 fsync flush；“append 成功”与“跨崩溃持久”仍需区分 |
| 批次 | Session 内存批次先验证全部成员再提交、按序通知；这是内存可见性保证 | Pi appendEntriesBatch 一次序列化写入；进程被杀时可留下完整记录前缀，不是崩溃原子事务 |
| 恢复 | persistence 提供物理有效日志；agent-loop 负责语义修复，先取得 write handle，再读日志、追加 closers、prepare Session | SessionExecution.recover 回放当前分支，追加缺失结果和结束事件并 flush，再交给运行时 |
| fork | 复制指定 seq 的包含端点前缀，追加 inherited end-seed 标记；用 forked 原因关闭开放尾部 | Pi 选树前缀后保守恢复；当前结束原因只有 interrupted，文字提醒原分支可能在切点后执行 |
| 写入所有权 | JSONL 后端具有进程内 write claim 以及原生平台跨进程 lease | Pi 当前要求宿主序列化 writer，尚未实现跨进程 lease |

上表 Harness 依据：[Session 类型](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/types.ts)、[Session 核心](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/index.ts)、[fork](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/fork.ts)、[agent-loop resume](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/agent-loop/src/index.ts#L758-L835)、[JSONL storage](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/storage.ts)。Pi 依据：[执行实现](../src/core/session-execution.ts)、[持久化说明](execution-persistence.md)、[会话管理器](../src/core/session-manager.ts)。

## 恢复算法：哪些已对齐，哪些不可混称

Harness 的 ToolCallRecovery 按 assistant tool-call 出现顺序维护 pending Map。tool/call 只给已有 pending 标记 callSeq；匹配 turn/step 且 surfaceOp=append 的 tool/result 才删除 pending。turn/start、turn/end、step/end 清空 pending。因此它只补开放尾部，**不会修复已闭合步骤中历史上缺失的结果**。openTurnClosers 在没有开放 turn 时返回空数组；若开放，按“缺失 tool/result → 开放 step/end → turn/end”追加。见 [repair.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/repair.ts)。

例如 assistant 请求 A、B，日志只记录 A 的开始且没有结果：恢复会给 A 追加 OUTCOME_UNKNOWN，给 B 追加 NOT_STARTED，然后关闭 step/turn。UNKNOWN 表示外部操作可能已经生效，不能推成失败；NOT_STARTED 表示日志没有开始记录，不能推成全局外部世界从未执行。fork 尤其如此：父分支可能在切点之后执行。参考实现对 forked 的两类错误都明确提示按工具语义决定重试，先核对外部状态。它提供保守事实和指导，不在 repair.ts 内执行重试或实现通用副作用门禁。见 [原因相关提示与结果构造](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/repair.ts#L29-L49)。

Harness 合成结果使用确定性 message id：`cause-tool-result-callId-seq`，seq 连续递增，time 复用最后真实事件的时间；tool/result 的 error 包含结构化 code/name，已开始结果的 sourceEventSeqs 指向 tool/call。fork 使用 forked 的 turn/end reason，而 crash 使用 interrupted。Pi 当前用 Date.now、原生消息和 SessionManager 分配的条目 ID，错误码包含在文本中，结束原因均为 interrupted。两者都可以通过回放后 pending 消失来做到重复恢复不再重复补结果；Pi 缺少同等确定性的修复身份及显式原因追踪，这是可追溯性差异，不应直接宣称恢复无法幂等。见 [Harness results](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/repair.ts#L157-L205)、[Pi missingResults](../src/core/session-execution.ts)。

## Flush、失败及存储能力

SessionStore.flush 收集本次所有监听器，Promise.allSettled 等待全部完成；出现失败时抛出按注册顺序找到的第一个失败；没有监听器时返回 false。Session 核心本身不提供文件持久化。单独发布、不经 agent 生命周期挂 writer 的 Session 不会自动持久化。见 [SessionStore.flush](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/index.ts#L1078-L1105)、[SessionStore 说明](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/index.ts#L815-L823)。

JSONL 后端的 live event 路径使用 200ms timer 触发批量写缓冲的 drain；这不是硬实时写入期限。drain 是 single-flight 且通过每 handle 的 mutation chain 串行；失败把 batch 放回缓冲队首、暂停自动 timer，下一次显式 drain/flush 可以重试并向调用者报错。直接 handle.append 在该后端的 Promise 成功返回时已经写入并 sync，handle.flush 还负责空会话 materialize；公共 SessionHandle 契约只把 flush 定义为跨后端通用 durability barrier，不能由 JSONL 的较强 append 语义推断所有后端一样。见 [storage.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/storage.ts#L187-L216)、[缓冲与失败路径](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/storage.ts#L270-L345)、[公共 handle 契约](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence/src/handle.ts#L84-L114)。

JSONL 的 appendLines 明确调用 writeFile 后 handle.sync；发生 partial write 或 sync failure 时尝试截断回旧长度并再次 sync，再抛原错误；回滚也失败则抛 AggregateError。首次 materialize 使用临时文件、sync 和平台相关发布操作；现有日志的 torn tail 在后续变更前处理。这些是存储失败处理，不保证“本地日志与远端工具效果”原子提交，也不能推成 exactly-once。见 [appendLines 与 rollback](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/index.ts#L1524-L1578)、[materialize](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/index.ts#L1380-L1486)。

JSONL 原生平台 write lease 覆盖 write handle 生命周期；POSIX 使用 flock 且核对 inode，Windows 使用基于路径的 named kernel semaphore。现有 session 在 write-open 时获取，fresh session 在首次 materialize 前获取；进程死亡由内核释放，无过期抢占。浏览器 worker 的 native flock 是单进程 stub。这是该固定后端的明确能力；Pi 目前没有此能力。见 [lease.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/lease.ts#L1-L28)。

checkpoint-policy 在带有效 Session 的 llm/stream 调下游前 flush；顶层 tools/execute 在工具体前 flush，nested tool 复用外层 durable call；agent/pre-step 也 flush。失败会阻止对应下游 model/tool dispatch。没有 sessionId 或不在 store 的 model call，以及无 agent/有 parent 的工具调用，不受同一监听器的独立 checkpoint。它是有范围的运行时策略，不能描述成所有 LLM/工具调用的全局事务层。见 [checkpoint-policy](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-checkpoint-policy/src/index.ts)。

## 元数据与重建

Harness header 在日志外保存 version/id/createdAt/cwd、isSeeded 和部分 lineage/composition 元数据；inheritedEventCount 是独立 Session 状态。日志内 request/header、request/context 等负责请求配置历史投影。resume 从 write handle.header 和持久日志 prepare Session，再进入 agent 初始化。因此“conversation/execution 的已记录事实从日志及存储头恢复”成立，“所有运行时状态只由一份事件日志恢复”不成立。当前工具注册、宿主认证、插件解释器和运行时配置仍需要重新装配，Session 甚至允许注册 message projection，解释器卸载后可拒绝继续派生。见 [header types](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/types.ts)、[resume](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/agent-loop/src/index.ts#L796-L835)、[projection 生命周期](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/index.ts#L826-L849)。

Pi 的任务计划、文件哈希对账、进度证据和显式续跑门禁属于本项目额外的应用层决策，不能作为“原版 Harness repair 已提供”的能力。恢复 intent 为只读也是本地产品策略。执行 turn/step 与任务完成状态必须分别解释。见 [本地 task runtime](task-runtime.md)。

## 建议的对齐顺序

1. **优先：写入所有权。** 对多进程 writer 做明确拒绝/lease，复用固定版 Harness JSONL 的生命周期与平台适配思路，不把纯超时 lock 文件当作进程所有权。
2. **优先：校验日志和状态重放。** schema-valid 不等于业务 transition-valid；加载时校验条目身份、父链和本项目事件，任务层校验批准、进度、检查证据和 completed 的关系。不要把执行日志验证器误当任务验证器。
3. **优先：把 fork 的事实与继续执行政策连起来。** 保留 forked 原因和切点来源；对 fork 的 NOT_STARTED 仍核对外部状态。可选择应用层拦截，此拦截是本项目增强，不能说 repair.ts 原本已经提供。对“选中分支但未新写记录即崩溃”定义恢复分支规则，这是 Pi 树结构特有事项。
4. **随后：结构化 recovery cause、错误码与来源。** 优先增加可读的 provenance，必要时采用确定性修复身份和时间；保持 Pi 原生消息只存一次。
5. **按需求：surface/projection 的可审计性和不可变性。** 先明确 Pi compaction/context editing 与原始执行分支的来源关系，再决定是否需新增字段；不必复制 Harness seq/surface 系统。
6. **按范围补齐：独立模型请求、嵌套工具和后台作业。** 先列真实调用路径及恢复需求；当前主循环 journal 不等于后台进程 reconnect 或全局 exactly-once runtime。

上述次序是本项目建议，不是 Harness 原样实现清单。同步写与 200ms 缓冲是实现策略差异；当前已经有显式 fsync 边界，不能仅因没有定时缓冲就判定没有持久化。采用缓冲前，应先实现写入所有权和失败处理验收。

## 本地复现与源码检查

以下四项于审计当日使用临时会话或内存 Session 实际运行并通过断言，无模型请求。临时脚本及会话已清理；复现步骤和结果记录如下。它们描述当前边界，并非声称已修复。

| 编号 | 最小步骤 | 实际结果 | 归类 |
| --- | --- | --- | --- |
| R1 | 写入消息 A、B；branch(A)；flush；重新 open | leaf 回到最后物理追加的 B，而不是 A | Pi 选择策略：branch 只改内存指针。若要求“恢复到刚选中的分支”，需额外持久化选择；不代表历史丢失 |
| R2 | 两个 manager 同时打开同一文件；分别基于同一 leaf 追加，再重新 open | 两条新记录成为同父节点的兄弟；无所有权冲突报错，最后追加的一支成为活动分支 | 真实缺口：当前仅靠宿主遵守单 writer 约束，不能支持并发写入 |
| R3 | 已批准任务处于 running；记录 assistant write 请求；原分支记录 tool/call；切回请求处的前缀并 recover | 当前分支得到 TOOL_NOT_STARTED；TaskPlanController.assertExecutable 仍放行 | 应用层缺口：切点后的原分支可能执行过，提示文字尚未成为硬门禁；此处演示启动记录和权限，不实际写文件 |
| R4 | created 后直接追加形状合法的 completed 任务事件；读取 controller.state | phase 被重放为 completed，未要求批准或验证 | 真实缺口：正常 finish API 有检查，存储重放的 completed 分支没有同等约束；需要异常写入或损坏日志才会暴露 |

R1/R2 依据：[branch、getBranch、_buildIndex 与 append](../src/core/session-manager.ts)。R3 依据：[missingResults](../src/core/session-execution.ts)、[assertExecutable 仅匹配 UNKNOWN 文本](../src/core/task-plan.ts)。R4 依据：[TaskPlanController.state 与 finish 的不同校验](../src/core/task-plan.ts)。

额外源码检查发现，原生 loader 会跳过内部无效 JSON 行；_buildIndex 不拒绝重复 id，getBranch/buildSessionPath 未做父链环检测。执行 replay 对拥有的事件版本、生命周期及截断的缺失父链有检查，但不能据此宣称整个 Session 文件已经完整验证。环形输入未实际运行，以避免阻塞进程。这属于加载信任边界的待补项。见 [loader、index、path](../src/core/session-manager.ts)、[execution replay](../src/core/session-execution.ts)。

Pi 当前也会按分支中的 system 消息恢复工具声明，但工具实现、认证和 MCP 连接仍通过当前运行时重新注册。任务 intent 初始化为只读，历史 intent 只用于审计；它不会在重启后自动授权执行。独立分类调用直接通过 ModelRegistry，不属于 SessionExecution 的主循环 turn/step 日志。见 [AgentSession._restoreToolsFromTranscript](../src/core/agent-session.ts)、[task extension](../src/extensions/task-runtime/index.ts)、[分类调用](../src/extensions/task-runtime/intent.ts)。

## 后续实现的验收条件

| 改动 | 应新增的验收 |
| --- | --- |
| 单 writer 生命周期 | 第二个 writer 在写入前被拒绝；正常关闭可重新取得；进程被杀后可恢复；读者无需取得写权限；恢复和尾部修复也必须处于写入所有权内 |
| 日志验证 | 重复 id、父链环、缺失父条目和损坏的本项目事件有明确错误；不会无限遍历或静默产生可执行状态；区分可修复尾片段与内部损坏 |
| 任务重放验证 | 未批准的 item_started、越界 item、没有对应开始的 check_finished、无合格检查的 completed，以及非递增计划版本均被拒绝；正常命令和重放共享状态转换约束 |
| fork 恢复门禁 | 分支切在 tool/call 前后都测试；保存恢复原因/来源；可能产生副作用的调用须核查后才能继续；普通崩溃中的 NOT_STARTED 与 fork 情形可区分 |
| 恢复中再崩溃 | 对每种合成结果和结束事件的完整前缀分别重开；保留已有结果，不重复补结果，不执行工具 |
| 存储失败 | 注入 partial write、fsync、回滚失败与首次建文件中断；禁止在不确定的日志上继续写入；不把一次 appendEntriesBatch 宣称为崩溃原子事务 |

树形 id/parentId 和 Pi 原生投影继续保留。完整 surface/projection 改造可归入后续 Context Management 部分；后台命令重连、外部服务的幂等与 exactly-once 不由此次 journal 修复提供。

## 本轮验证与交付范围

本轮只新增本对照文档，并在 [execution-persistence.md](execution-persistence.md) 中增加索引；未修改运行时代码、依赖或事件格式。已有相关回归测试 **13 个文件、163 项全部通过**，包含杀进程后的恢复和任务文件核查。测试通过证明既有覆盖仍成立，不代表上文待补项已经实现或通过故障矩阵验收。

复测命令（packages/coding-agent 目录）：

```powershell
node ../../node_modules/vitest/dist/cli.js --run test/session-execution.test.ts test/suite/agent-session-execution.test.ts test/session-manager test/task-plan.test.ts test/suite/task-runtime.test.ts test/suite/task-intent.test.ts
```

