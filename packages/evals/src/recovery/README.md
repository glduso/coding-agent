# 五题任务恢复评测

固定使用 C++ 49、128、11，以及 Scikit-learn-11310、Scikit-learn-10297。先在当前版本完成 5 次无故障对照，再对每题各注入 Agent 崩溃、MCP 服务重启、模型 API 响应中断，共 15 次故障运行。

## 执行

从仓库根目录运行，提前设置 `DEEPSEEK_API_KEY` 并准备 C++17 编译器、Docker Linux 引擎，以及项目的官方 Harness Python 环境。会产生真实模型费用。

```powershell
# 使用短路径，避免 Windows 文件路径过长。输出目录必须为新批次。
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/recovery/cli.ts ../.task-tools/my-recovery baseline
# 仅在五题对照都通过完整运行时验收，且两道仓库题通过官方判分后允许执行
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/recovery/cli.ts ../.task-tools/my-recovery faults
```

当前控制器沿用本项目的 `.task-tools/swebench-venv/Scripts/python.exe`。其他环境需将官方 Harness 安装路径适配至控制器。故障组禁止修改无故障对照时冻结的运行器源码。

## 相同任务与预算

所有组都要求真实调用只读 MCP `lookup(key=token)` 并保存返回标记，避免只有 MCP 故障组多出任务要求。各任务从全新工作区和 Session 开始，不读取基线题解；崩溃恢复在同一次尝试内重新打开原 Session，不重新初始化工作区。

每次任务最多 100 次工具调用、4 次 prompt、10 分钟。崩溃前后累计预算，不在新进程中补充额度；编译和官方判分在独立验收阶段执行。MCP 重启与 API 中断不重启 Agent 进程。

## 故障与核验

- Agent 崩溃：首个代码写入的文件效果及任务事件已持久化，原生工具结果尚未返回时，由父进程强杀子进程。重新打开 Session，核对任务、计划、批准、进度、证据、检查结果与文件记录；比较检查点文件 Hash 后，才通过 `/task resolve-call` 模拟用户确认不确定写入。
- MCP 重启：复用原生 MCP 扩展及现有 stdio fixture，服务收到首次调用时退出。要求新进程建立、重试成功且标记内容正确。
- API 中断：复用真实 DeepSeek 转发网关，仅在活动计划项执行期间切断一次已开始返回的响应流，之后恢复转发。

恢复核对在重新打开 Session 或故障后的下一次模型请求前执行，避免将模型后续正常修改误认为恢复错误。位置索引可以因调用收尾前进，业务计划内容和证据必须一致。文件核对只信任每条路径的最后一次持久化预期 Hash，文件存在不等于操作正确。

重复写入指标识别恢复后对受影响路径的首次相同内容重写，不能证明任意外部系统的恰好一次执行。MCP fixture 是只读服务，也不覆盖外部写操作提交后丢失响应的恢复语义。

## 结果

每组的 `recovery-results.json` 保存运行时结果，`qualification.json` 保存两道仓库题的官方判分。各题目录包含检查点、恢复核对、故障证明、Session、Trace、审批、用量和代码产物。代码通过、恢复状态一致、完整任务结束分别统计，任何一项缺失都不能宣称完整恢复成功。

对照未通过时不启动故障组。资格筛选的失败记录应保留并披露；筛选后的恢复结果只描述能够完成这些任务的条件，不代表任意任务的普遍恢复率。

离线验证：

```powershell
cd packages/evals
node ../../node_modules/vitest/dist/cli.js --config vitest.test.config.ts --run test/task-recovery.test.ts test/task-budget.test.ts test/swebench-worker.test.ts test/swebench-budget.test.ts
```
