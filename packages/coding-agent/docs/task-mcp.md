# 第 10 部分：开放 MCP 任务调用

Task Agent 使用 Pi 已有的 MCP 客户端、连接管理、工具注册、`tool_search`、codemode 和资源工具。本次补齐任务层的工具可见性与权限衔接，没有增加第二个 MCP 客户端、执行循环或事件格式。

## 配置与启动

配置仍使用 Pi 的用户级 `mcp.json`（默认 `~/.pi/agent/mcp.json`）和受信任项目的 `.pi/mcp.json`。已有配置直接沿用；没有自动安装或添加真实服务器。配置、OAuth、stdio / HTTP、服务器状态及故障处理见[原生 MCP 文档](mcp.md)。

配置服务器后，照常运行 `task-agent.ps1 --project <目录>`。通过 `/mcp` 查看状态、登录、重连、启停或调整 exposure；修改外部配置后使用 `/reload`。项目配置仍受 Pi 项目信任控制。

启动入口将原生 `mcp`、`codemode`、`tool-search` 以 Pi 的 `builtin` 资源装配，来源分别为 `builtin:mcp` 等。它们遵守 Pi 的内置扩展禁用和替换规则，例如设置 `extensions: ["-builtin:mcp"]` 后不连接服务器；用户替换插件不会继承原生资源适配器的权限。

SDK 使用 `DefaultResourceLoader` 装配 Task Agent 时，也应沿用这一来源信息：

```ts
extensionFactories: [
  { name: "codemode", factory: createCodemodeExtension(), builtin: true, replaceable: true },
  { name: "tool-search", factory: createToolSearchExtension(), builtin: true, replaceable: true },
  { name: "mcp", factory: createMcpExtension(), builtin: true, replaceable: true },
  createTaskRuntimeExtension(sessionManager),
]
```

这些标识由受信任宿主装配。普通未标记扩展仍按未知工具处理，不能仅靠工具名、前缀或 `readOnlyHint` 自行声明只读权限。

## 模型调用边界

| 能力 | 可用阶段 | 确认与日志 |
| --- | --- | --- |
| 原生 `tool_search` | 讨论、澄清、规划、验证及执行 | 本地工具元数据搜索自动允许，记录为 read；搜索不等于执行或批准 |
| 原生 `list_mcp_resources` / `list_mcp_resource_templates` / `read_mcp_resource` | 讨论、解释、规划、待审批及执行等读取场景 | 每次确认具体参数，记录为 read；无需创建代码修改任务 |
| 普通 `mcp__<server>__<tool>` | 当前意图允许继续、计划已批准、任务可执行；执行阶段先开始计划项 | 保守记录为 unknown，每次具体参数确认，不依赖服务器注解 |
| codemode 包装调用及其 MCP 子调用 | 同普通 MCP 工具 | 包装脚本和每个子调用独立确认；父调用批准不授权子调用 |

需要确认而没有确认 UI，或用户拒绝时，不向远程工具/资源端点派发本次调用。连接握手、工具目录发现、登录与手动 `/mcp` 操作仍按 Pi 原有宿主配置和用户命令执行；本表针对模型发起的工具调用，不给网络连接增加另一套审批。

`readOnlyHint`、`destructiveHint`、`idempotentHint` 仍是服务器声明。只读资源例外只识别宿主原生 MCP 适配器提供的三个协议入口，不把普通服务器工具改成只读。同名自定义工具没有该例外。

## 发现、执行与恢复

`direct` 工具按 Pi 规则声明；`deferred` 或默认 `codemode` 暴露的工具可以通过原生 `tool_search` 按需加载，也可以在已批准任务中由 codemode 调用。隐藏工具和禁用服务器继续由 Pi 排除。资源采用间接暴露时，可搜索 `read_mcp_resource` 等名称后直接调用，无需为了查询资源执行 codemode 脚本。

任务同步现在保留执行中已加载的 deferred 工具，包括计划项进度更新、运行结束及下一条继续请求的临时意图判断。进入只读讨论后仍收窄普通工具；再次需要时可以重新搜索。服务器定义变更、重连、禁用及工具撤回的行为继续由 Pi 管理；最终派发前仍核对当前定义及任务授权，不缓存历史批准。

所有调用都经过第 5 部分的同一链路：最终参数校验、权限、guard、decision / dispatch Flush、原生执行、settled 和 Pi 结果持久化。codemode 子调用保存 parentToolCallId，输出和 structuredContent 沿用 Pi 的处理。

普通 MCP 成功结果可以用作计划项证据；失败结果不可以，也不能替代最终 `run_check`。unknown 派发会使已有最终验证失效，资源与本地搜索按 read 记录。超时和取消沿用原生信号，不自动重试远程工具；中断后没有 settled 的未知副作用继续要求 `/task resolve-call <调用ID>` 核查，不自动重放。

本阶段沿用 Pi 已有传输、OAuth、超时和资源格式支持，没有承诺任意远端操作可撤销或 exactly-once，也没有实现通用服务端任务重连。服务器自身遵守协议的程度及命令对工作区的修改，仍不具备 write/edit 包装层的 Hash 核查保证。

## 验证

`test/suite/task-mcp.test.ts` 使用真实 `DefaultResourceLoader`、原生 MCP 客户端及内存 JSON-RPC 传输，与 faux 模型配合。覆盖直接调用、延迟发现和保留、codemode 子调用独立授权、三种资源入口、拒绝/无 UI 不发送请求、注解和同名工具不能提权、错误证据拒绝、超时/取消不重试、pending dispatch 门禁和内置 MCP 禁用。

另外回归原生 `test/suite/agent-session-mcp.test.ts`、项目 CLI、任务意图、权限、Skill 和 Context Management 测试。没有接入用户真实 MCP 服务器、修改凭据或调用在线模型。
