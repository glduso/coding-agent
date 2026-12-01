# 第 4 部分：持久化基础

本阶段保留 Pi 的树形 Session JSONL、消息投影和 Agent Loop。写入所有权、定时 drain、失败保留批次、回滚和新文件发布，适配自 DeepSeek Harness 固定版本 `841f76d3c51966375ebed9b25512ebce4ac02079` 的 JSONL 后端；不引入另一份消息日志或 Harness 运行时。

## 已实现的行为

| 层 | 接口与保证 |
| --- | --- |
| 读取 | `loadEntriesFromFile()`、`SessionManager.open()` 只读文件，不补换行、不截断、不把迁移写回磁盘、不初始化空文件 |
| 写入权 | 首次实际写入或 `prepareForWrite()` 取得独占租约；恢复也必须取得写入权；文件内容自读取后变化则拒绝写入，要求重新打开 |
| 接受事件 | append 方法同步序列化并接受到内存，约 200ms 后批量 drain；序列化或接受失败撤回该次内存追加 |
| 持久化 | `flush()` 取消定时任务，写完并同步全部已接受批次；失败向调用者传播。首次取得已有文件的写入权后，即使没有新事件，首次 Flush 也同步已有前缀 |
| 关闭 | `close()` 排空 writer 并释放租约；只读快照关闭不取得写入权。关闭失败仍释放租约并报告错误，之后必须重新打开 |
| 物理恢复 | writer 校验完整前缀后，保留并补换行的完整尾记录，或截断不完整 JSON/UTF-8 尾片段；内部损坏不能当作可执行日志跳过 |
| 执行恢复 | `SessionExecution.recover()` 继续补缺失工具结果与结束事件；不执行工具；每种修复批次完整前缀都可再次恢复 |
| 业务重放 | 计划、批准、计划项、证据、检查开始/结束和完成关系，使用命令与重放共享的转换校验；损坏任务在宿主装配扩展前拒绝，避免扩展错误被隔离后缺少执行门禁 |

append 返回不等于已持久化。定时器不是硬实时保证，且不会单独阻止进程退出；需要可靠保存时必须调用 Flush 或 Close。Pi 运行时在主模型请求、模型工具执行、低层运行完成和最终收尾处保留持久化检查点。

尚未包含对话的新 Session 配置条目可留在内存，避免仅打开终端就生成日志；显式 Flush 可以发布纯状态 Session。旧版文件只在内存迁移，首次写入时在独占权下发布迁移后的完整快照。

## 写入者独占

Windows 使用按规范化路径派生名称的内核信号量；POSIX 使用 `flock(LOCK_EX | LOCK_NB)` 并核对锁文件 inode。没有按时间过期抢占。正常关闭释放租约，进程死亡时由内核释放；读者无需获取租约。POSIX 的 `.jsonl.lock` 是稳定锁 inode，不在释放时删除。

租约面向使用本协议的本机进程。符号链接通过 realpath 归一，Windows 路径名称折叠大小写；硬链接日志拒绝写入。不要删除存活 writer 的 POSIX 锁文件。任意外部程序直接修改文件不受本协议约束；初次接管检查内容摘要，后续 drain 检查预期文件长度，这不是防篡改存储。

已有进程持有 writer 时，另一个进程仍可读取历史，不能恢复或追加。旧快照即使等到租约释放，也不能悄悄用旧 parent 继续写入；需要重新打开，避免静默产生兄弟分支。

## 失败处理

1. 普通追加失败：尝试截断回原长度并同步；成功后保留整个待写批次，暂停定时重试并阻止接受更多事件。显式 Flush 可重试，不重复成功前缀。
2. 写入与回滚都失败：保留两个错误，永久停止该 writer；不能靠再次 Flush 继续，必须关闭并重新读取、恢复。
3. 写入已同步但关闭描述符失败：永久停止该 writer，避免重试时重复追加。关闭仍释放写入权。
4. 新文件或迁移：先写同目录随机临时文件并同步，再发布目标。Windows 用 `MoveFileExW(..., MOVEFILE_WRITE_THROUGH)`；POSIX 使用同目录 link/rename 并同步父目录。发布前失败不留下半个正式日志；发布后发生不确定错误则停止 writer。
5. 异步定时 drain 失败：错误保存在 writer 中，不产生未处理异常，也不后台循环重试；下一次追加、Flush 或关闭会看到错误。

日志批次并非多事件崩溃原子事务，进程可能留下若干完整记录及尾片段。日志和工具外部副作用也没有原子事务关系，不能因此宣称工具只执行一次。实际断电、设备故障和网络文件系统没有在本阶段实机验证。

## 接入现有代码

```typescript
const history = SessionManager.open(sessionFile);
try {
  const messages = history.buildSessionContext().messages;
  // 读取、展示或索引；不会修改源文件，也不会阻挡 writer。
} finally {
  history.close();
}
```

执行端向 Pi 传入同一个 manager，`AgentSession` 在恢复时接管写入权。不要再为同一文件创建第二个执行实例。独立使用 SessionManager 的 SDK 调用者负责显式 Flush/Close；使用完整运行时则 `await runtime.dispose()`，让在途工具先结束，再排空日志和释放租约。切换会话和 fork 继续使用 Pi 原生入口。

## 来源、依赖和验证

- 适配源码：[Harness lease](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/lease.ts)、[Windows 原语](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/win32.ts)、[存储缓冲](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/storage.ts)、[物理持久化](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/session/session-persistence-jsonl/src/index.ts)。[MIT 许可证](licenses/deepseek-harness.txt) 随项目保留。
- 原生绑定使用固定版本 `koffi@3.3.8`，MIT 许可。安装脚本的预编译检查和本地编译回退已审查并记入依赖检查允许名单；本次安装使用 `npm install --ignore-scripts`，通过可选平台包加载预编译模块，没有运行生命周期脚本。发布依赖和 installer 锁文件已同步。
- 本机 Windows 验证真实进程间排他、正常关闭及 SIGKILL 后接管、批量与 Flush、部分写入和同步/回滚/关闭失败、旧快照拒绝、尾片段只读与恢复、修复前缀幂等、日志结构和任务转换拒绝。POSIX 路径按参考算法实现，尚未在 POSIX 主机运行测试。

从 `packages/coding-agent` 运行新增故障与转换测试：

```powershell
node ../../node_modules/vitest/dist/cli.js --run test/session-persistence.test.ts test/task-replay.test.ts
```

第 5 部分已补上[统一工具分类、权限与派发记录](tool-permissions.md)，包括嵌套工具的副作用继续门禁。2026-11-30 已进一步补齐 leaf 选择持久化、fork 原因/切点与副作用复核，见[分支选择与 fork 恢复](execution-persistence.md#branch-selection-and-fork-effects)。后台 Job 重连仍不在当前范围内。
