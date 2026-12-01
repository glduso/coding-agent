# 第 11 部分：项目 Memory System

同一个启动／显式项目目录的 Session 共享长期记忆；子目录、其他项目及不同的符号链接目录身份不自动合并。项目边界沿用第 7 部分，Windows 目录比较忽略大小写。本阶段不增加跨项目用户级记忆。

读取和检索自动允许；新增、替换和删除由模型提出，用户逐次确认后执行。普通对话、工具输出和完成任务不会自动写入。保存的是确认后的项目事实、约定、偏好和经验，不是 Session 历史，也不是计划批准记录。

## 复用来源

固定版 Harness 的 [Memory 文档](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/docs/user/guide/mcp-memory.md) 提供默认关闭的第三方 MCP 接入示例，不是内置长期记忆引擎。

本实现借用文档所固定的 MCP Reference Memory：`modelcontextprotocol/servers@6dd0a683e198783e30feabf7abaf42f925bd18b1`，[`src/memory/index.ts`](https://github.com/modelcontextprotocol/servers/blob/6dd0a683e198783e30feabf7abaf42f925bd18b1/src/memory/index.ts) 的 `KnowledgeGraphManager` 实体、观察记录、去重及忽略大小写子串检索方式。保留[上游许可文本](licenses/mcp-reference-memory.txt)，源码注明修改及来源。

本地适配增加了明确的项目身份、来源 Session、更新时间、版本冲突检查和文件大小限制。文件写锁及原子发布复用第 4 部分 `acquireSessionLease`、Windows 发布函数和 `SessionJournal.publish` 的落盘方式，不将 Memory 文件伪装为 Session。没有安装或启动第三方服务，也没有引入 SDK、数据库或 embedding 依赖。

为保持范围简单，本阶段没有关系图、向量检索、自动总结、合并冲突、遗忘任务或自动判断记忆真伪。检索是字符串匹配，不宣称语义搜索。

## 使用与工具

可以直接对 Task Agent 说：

```text
记住：这个项目提交前要运行 npm run check。
查一下这个项目之前约定的验证命令。
把验证约定改成……
删除之前保存的“Validation”记忆。
```

模型决定调用工具，新增／修改／删除时弹出具体参数确认。

| 工具 | 行为 |
| --- | --- |
| `memory_search` | 按名称、类型和观察内容忽略大小写子串检索；空 query 列出最近记录；返回名称、摘要、总数和 revision。无需确认 |
| `memory_read` | 按 name 读取一条完整记录和当前 revision；不存在时 entry 为 null。无需确认 |
| `memory_write` | action 为 upsert 时替换该名称的全部观察记录，delete 时删除；必须提供从读取／检索获得的 expectedRevision。每次确认，无 UI 则拒绝 |

一条记录有 name、entityType、observations、updatedAt 和 sourceSessionId。相同 observation 在保存时去重。更新已有记录前应先读取完整内容；upsert 是替换，不是隐式追加。

记忆工具在讨论、规划、待审批及执行阶段都可见。记忆写入独立于代码修改计划，不需要为了记住偏好而创建 coding task；确认记忆写入也不批准代码计划或开放普通执行工具。授权绑定任务扩展自己注册的定义对象，同名扩展不能继承。

`memory_write` 作为 write 进入现有工具日志和恢复门禁。与其他 write 一样，有活动任务时会保守地使之前的最终验证失效；它不修改计划版本、批准或计划项进度。存在未核查的中断副作用时，先执行既有核查流程，再提出新的记忆更新。

## 上下文与召回

每次模型请求临时读取当前项目记忆，注入最近八条的名称、类型和摘要。每条摘要最多 600 个 UTF-16 单位，复用 Pi 的 Unicode 安全切片；工具搜索最多返回 20 条摘要。完整正文通过 `memory_read` 获取，不把所有记录反复塞入上下文。

常驻提示指导模型在历史事实相关时使用 `memory_search/read`；没有后台模型或隐藏的额外模型调用。自动索引不等于保证模型每次都会检索到正确记录。

索引作为标明“reference data”的临时 task-context 数据发送，不追加到 Session JSONL。压缩或新 Session 后重新读取存储；同项目新 Session 能召回确认的记忆，其他项目不能。普通 Session 的消息和分支进度仍独立。

当前用户请求与真实任务事件优先；记忆中的“已批准”“检查通过”“任务完成”不改变执行门禁。修改或删除影响以后读取的长期记忆，不回写旧 Session 消息或旧摘要。项目内各分支共享记忆，回到旧分支不会撤销已经确认的长期记忆更新。

## 存储与一致性

默认位置为 Pi 当前配置目录下 `memory/<完整项目路径的 SHA-256>.jsonl`。完整路径先按 Pi 规则归一，Windows 忽略大小写；文件头还保存项目路径及版本并再次校验，避免仅凭目录名匹配。存储位于项目代码目录之外，不修改 AGENTS.md 或项目源文件。

SDK 可通过 `createTaskRuntimeExtension(manager, { memoryDir })` 显式选择存储根目录；同一组共享会话需使用同一目录。默认读取为空时不创建目录或文件。

每次写入取得现有跨进程内核写锁，重新读取并核对 expectedRevision，然后写同目录临时文件、fsync、原子发布；POSIX 还同步目录。锁冲突立即报错，不抢占。写入或临时文件同步失败保留旧快照并释放锁。发布后目录同步失败可能具有不确定结果，应重新读取 revision，不盲目重试。

同项目多 Session 发生更新冲突时，旧 revision 被拒绝，模型需重新读取并再次提出确认；不会静默覆盖。损坏 JSONL、重复记录、未知版本、外项目文件头及越界符号链接均报错，不自动清空重建。记忆损坏时仍保留任务上下文和任务权限检查。

当前限制：每项目最多 128 条、文件最多 512 KiB；每条最多 8 个 observation，每项最多 2,000 字符，名称最多 160 字符，类型最多 80 字符。超过限制明确报错，需删除或精简过时记录，没有自动压缩或隐式删除。

## 验证

`test/project-memory.test.ts` 验证跨实例持久化、目录隔离、路径编码碰撞、Windows 大小写、检索及 Unicode、替换／删除、陈旧更新、损坏文件、文件锁、写入／fsync 失败、大小限制和符号链接。

`test/suite/task-memory.test.ts` 使用 faux provider，覆盖确认与无 UI 拒绝、新会话及压缩后召回、独立项目、确认期间发生并发更新、替换／删除分别确认、记忆不能授予代码权限、不自动记录对话、损坏数据保留、pending dispatch 和同名工具不能提权。没有调用在线模型或真实外部 Memory 服务。
