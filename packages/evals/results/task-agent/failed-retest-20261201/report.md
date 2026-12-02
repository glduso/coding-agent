# Task Agent 真实模型评测报告

本批仅复测上一轮完整题面评测失败的 11 道题，每题独立运行一次，故障恢复保持暂停。当前使用中文提示词和六项提示词／证据改进。此结果是失败子集的复测，不能与旧轮成功结果拼接为新版 40 题通过率，也不能单独归因于某一项提示词修改。

模型：deepseek-flash。已有结果：11/11；批次完成。协议创建时间：2026-12-01T02:50:01.783Z（UTC）。

本轮使用固定 Hot100 题单与自行编写的本地测试，统一为 TypeScript solve(input) 的 JSON 接口；链表、树以数组编码。结果不是力扣官方 AC，也不证明所有复杂度和原生指针操作约束均满足。
题面版本：力扣官方完整题面（原始 HTML、全部官方示例、约束、进阶要求和图片链接）及 TypeScript 模板，另附 JSON 调用适配说明。没有提交到力扣官方判题。

## 编码与工具

| 指标 | 结果 |
| --- | --- |
| 算法代码通过本地测试 | 11/11 (100.0%) |
| 编码任务完整完成（含计划、证据与最终验证） | 11/11 (100.0%) |
| MEDIUM：代码测试 / 完整完成 | 8/8 (100.0%) / 8/8 (100.0%) |
| HARD：代码测试 / 完整完成 | 3/3 (100.0%) / 3/3 (100.0%) |
| 定向工具场景通过 | 0/0 |
| 记录的工具结果为错误 | 1/211 (0.5%) |
| 被权限拒绝的调用 | 1 |

工具场景按实际结果和权限判断，允许多种合理的读取/搜索路径。调用成功率不等于工具选择正确率；错误可能来自参数、计划证据、被拒绝的权限、预期故障或失败测试。
本轮 0 个编码运行未建立任务，仍计入失败；具体意图分类决策保存在 summary.json 的 intentFailures 中。

## 故障恢复

| 故障 | 计划次数 | 实际注入 | 状态保留 | 恢复后完整完成 |
| --- | --- | --- | --- | --- |
| agent-crash | 0 | 0 | 0 | 0 |
| mcp-restart | 0 | 0 | 0 | 0 |
| api-interruption | 0 | 0 | 0 | 0 |

Agent 崩溃在文件效果已落盘、原生工具结果尚未落盘时强杀真实进程，再打开同一 Session。MCP 在请求处理中退出真实 stdio 子进程，再由原生客户端重连。API 故障通过转发真实 DeepSeek 请求的本地代理截断一次响应流。脚本使用原有审批界面回调，不直接批准控制器状态。

每个失败、超时、未注入或缺失运行都保留在计划分母中。各 10 次仅代表本轮观测；状态保留与最终完成分别计数。

## 用量

模型响应记录 203 条；已知输入（含缓存）1530972 tokens，输出 34545 tokens。按 Pi 模型目录估算的已知费用约 USD 0.1658。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。

## 常见工具错误

- 1 次：bash: User denied or dismissed tool approval

## 逐项结果

| ID | 完整通过 | 代码测试 | 阶段 |
| --- | --- | --- | --- |
| [coding-560](https://leetcode.cn/problems/subarray-sum-equals-k/) | 通过 | 6/6 | completed |
| [coding-73](https://leetcode.cn/problems/set-matrix-zeroes/) | 通过 | 5/5 | completed |
| [coding-54](https://leetcode.cn/problems/spiral-matrix/) | 通过 | 5/5 | completed |
| [coding-240](https://leetcode.cn/problems/search-a-2d-matrix-ii/) | 通过 | 5/5 | completed |
| [coding-102](https://leetcode.cn/problems/binary-tree-level-order-traversal/) | 通过 | 5/5 | completed |
| [coding-200](https://leetcode.cn/problems/number-of-islands/) | 通过 | 5/5 | completed |
| [coding-79](https://leetcode.cn/problems/word-search/) | 通过 | 5/5 | completed |
| [coding-33](https://leetcode.cn/problems/search-in-rotated-sorted-array/) | 通过 | 6/6 | completed |
| [coding-124](https://leetcode.cn/problems/binary-tree-maximum-path-sum/) | 通过 | 6/6 | completed |
| [coding-84](https://leetcode.cn/problems/largest-rectangle-in-histogram/) | 通过 | 6/6 | completed |
| [coding-4](https://leetcode.cn/problems/median-of-two-sorted-arrays/) | 通过 | 6/6 | completed |

完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。
## 复测结论

- 上一轮完整题面评测失败的 11 道题，本轮 11/11 完整通过；Medium 8/8、Hard 3/3，本地独立验收用例合计 60/60。
- 11/11 首次意图为 change；11/11 任务文件包含官方完整中文 HTML，原生读取结果确认 11/11 实际读取完整题面。
- 原生工具结果 211 条，错误 1 条：第 79 题尝试使用 bash 查看文件哈希和目录，被固定审批脚本拒绝。随后继续通过已有工具完成任务。无 complete_plan_item 证据引用错误。
- 所有公开测试文件哈希保持不变，评测期间冻结的产品／评测源文件哈希未变化，生成产物中未发现 API key。
- 每题本轮仅运行一次。该失败子集不能代表新版完整 40 题成绩；结果仍为本地 JSON 接口验收，不是力扣官方 AC。
