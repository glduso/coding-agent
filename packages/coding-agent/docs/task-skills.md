# 第 9 部分：Skill System 核对与接入

Task Agent 使用 Pi 的原生 Skill System。启动入口已通过 `createAgentSessionServices` 装配 `DefaultResourceLoader`；本次补充 Skill 资源读取权限，以及显式调用与任务意图的衔接，没有移植第二套注册表或新增 `skill` 工具。

## 固定版本核对

Harness 参考版本沿用 `841f76d3c51966375ebed9b25512ebce4ac02079`。依据：[Skill 子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/docs/subsystems/skills.md)，尤其是 Local discovery priority、Summaries、Session catalog and tool contract。

| 机制 | Harness 固定版本 | 本项目适配 |
| --- | --- | --- |
| 发现与冲突 | Provider 注册表、作用域及来源排序 | 复用 Pi ResourceLoader 的发现、覆盖顺序和诊断；权限只使用最终胜出的目录 |
| 渐进加载 | 目录只提供名称和描述，`skill` 工具按需加载正文 | Pi 系统提示提供名称、描述、路径，模型通过 `read` 按需读取正文 |
| 显式调用 | 用户调用加载相应工作流 | 保留 Pi `/skill:name <请求>` 展开及相对资源目录提示 |
| 资源基准 | `resourceBase` 指明本地、URL 或 Provider 资源位置 | 使用 Pi 的本地 Skill 文件及其目录，不增加远程资源 Provider |
| 目录更新 | Provider 失效通知、监控、持久目录替换 | 使用 Pi `/reload`、当前 ResourceLoader 和系统提示，不另写目录事件 |
| 调用控制 | 分开控制模型和用户调用 | 保留 Pi `disable-model-invocation`；未增加独立 `user-invocable` 语义 |
| 恢复与压缩 | 根据可见目录重新发布当前目录 | 使用 Pi 原有系统提示和会话恢复；正文需要时重新读取，不增加“已激活 Skill”持久状态 |

这是机制适配，未宣称与 Harness 的 Provider、目录日志或调用策略完全相同。Pi 自身实现位于 `src/core/skills.ts`、`resource-loader.ts`、`agent-session.ts`，使用方式见[原生 Skills 文档](skills.md)。

## 使用方式

优先使用目录形式：

```text
<project>/.pi/skills/my-workflow/
  SKILL.md
  references/guide.md
  scripts/check.mjs
```

用户级目录为 Pi 当前配置目录中的 `skills/`，默认 `~/.pi/agent/skills/`；还支持 Pi 原有 `.agents/skills`、设置中的 Skill 路径及 Pi package 来源。项目 `.agents` 的祖先发现规则继续遵循 Pi，不改变第 7 部分 Project 的目录身份。

`SKILL.md` 采用 Pi 原有 frontmatter：

```markdown
---
name: my-workflow
description: Explain or implement the project's validation workflow.
---

Read references/guide.md first. Execute scripts only when the current request and host permissions allow it.
```

例如：

```text
/skill:my-workflow 解释这个流程，不要修改代码
/skill:my-workflow 按这个流程修复登录校验
```

第一种保持只读；第二种进入现有探索、计划和版本审批流程。分类器收到用户的附加请求和 Skill 名称，不把整段流程正文当作用户的改代码要求；意图判断使用的历史也去掉展开的 Skill 正文。任务事件中的 request 保存用户的实际改动要求，完整展开消息仍由 Pi 保存并发送给模型。

只输入 `/skill:name` 时，Task Agent 先询问具体目标，不从流程正文推定改代码授权；未知或读取失败的 Skill 命令进入澄清。`/skill:name` 和手动构造的 `<skill>` 文本均不会批准计划，也不授予文件权限。读取权限来自实时目录，不来自消息中的 location。

## 资源权限

采用本轮确认的边界：Pi 当前已发现的 Skill，允许模型自动读取其入口文件及 bundle 目录内资源。权限复用原生 `read`、`grep`、`find`、`ls`，不执行脚本。

- 只使用 `pi.getCommands()` 中 `source: skill` 的当前条目；不把整个用户配置目录、包目录或 Skill 搜索根目录放开。
- `SKILL.md` bundle 复用工作区的词法路径和 realpath 包含检查；目录外符号链接、相邻同前缀目录及其他外部文件继续走原有逐次确认，无确认 UI 时拒绝。
- Pi 支持的独立 Markdown Skill 只自动放行入口文件，避免把它的普通父目录整体放开。单独符号链接入口也只授予该文件，不据此放开无关父目录。
- 实际派发前重新核对实时目录及解析路径，目录移除或符号链接更换会拒绝这次读取。`/reload` 后权限随新目录生效，不保留旧白名单。
- 脚本、bash、PowerShell、`run_check`、写入及扩展工具继续使用第 5 部分权限；`allowed-tools` 不授予自动执行能力。Skill 不能批准计划或替代真实验证证据。

Pi 的显式 `/skill:name` 由宿主直接读取入口，这是原生用户命令路径；新增权限逻辑处理的是模型发出的读取工具调用。`disable-model-invocation` 控制自动提示和选择，不提供文件访问隔离；知道路径后的原生读取仍服从上述规则。

本阶段没有自动下载第三方 Skill、安装包、启动脚本或部署 Provider。Pi 原有加载和 `/reload` 行为保留；配置及受信任扩展仍属于宿主的信任边界，本层不是操作系统沙箱。

## 验证

新增 `test/suite/task-skills.test.ts`，使用真实 `DefaultResourceLoader`、临时 Skill 文件和 faux provider，验证描述按需披露、外部入口/参考文件读取、符号链接和目录变更前的复核、独立 Markdown 边界、显式调用的意图区分、实际任务目标、正文中的结束标签、无参数/未知/读取失败、隐藏自动选择、关闭 Skill 及元数据不能提升权限。

回归运行原生 `skills.test.ts`、`sdk-skills.test.ts`、冲突覆盖测试及 Task Agent 的意图、权限和上下文测试，不调用真实模型。
