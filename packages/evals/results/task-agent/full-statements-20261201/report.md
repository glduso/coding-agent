# Task Agent 真实模型评测报告

本轮为完整官方题面的独立重跑，仅包含 40 道编码题，故障恢复保持暂停。40 个任务文件均包含官方完整题面；原生工具日志确认 30 个运行实际读取到了完整正文，其中 29 个完整通过。

11 个失败均未建立编码任务：10 个被误判为继续不存在的任务，在读取题目前停止；第 33 题被误判为 general，虽然只读了完整题面，仍未进入编码流程。未发生进入代码验收后测试不通过的运行。这不能证明算法能力为 100%，因为验收仅为本地有限用例，且链表、树使用 JSON 适配。

与上一轮简化题面相比：代码测试通过 33/40 → 29/40，完整任务完成 32/40 → 29/40。每题每轮仅运行一次，入口分类和模型输出存在波动，因此不能将差异归因于完整题面。逐题变化及题面读取核对见 comparison.json。

模型：deepseek-flash。已有结果：40/40；批次完成。协议创建时间：2026-12-01T01:58:19.054Z（UTC）。

本轮使用固定 Hot100 题单与自行编写的本地测试，统一为 TypeScript solve(input) 的 JSON 接口；链表、树以数组编码。结果不是力扣官方 AC，也不证明所有复杂度和原生指针操作约束均满足。
题面版本：力扣官方完整题面（原始 HTML、全部官方示例、约束、进阶要求和图片链接）及 TypeScript 模板，另附 JSON 调用适配说明。没有提交到力扣官方判题。

## 编码与工具

| 指标 | 结果 |
| --- | --- |
| 算法代码通过本地测试 | 29/40 (72.5%) |
| 编码任务完整完成（含计划、证据与最终验证） | 29/40 (72.5%) |
| MEDIUM：代码测试 / 完整完成 | 22/30 (73.3%) / 22/30 (73.3%) |
| HARD：代码测试 / 完整完成 | 7/10 (70.0%) / 7/10 (70.0%) |
| 定向工具场景通过 | 0/0 |
| 记录的工具结果为错误 | 86/685 (12.6%) |
| 被权限拒绝的调用 | 14 |

工具场景按实际结果和权限判断，允许多种合理的读取/搜索路径。调用成功率不等于工具选择正确率；错误可能来自参数、计划证据、被拒绝的权限、预期故障或失败测试。
本轮 11 个编码运行未建立任务，仍计入失败；具体意图分类决策保存在 summary.json 的 intentFailures 中。

## 故障恢复

| 故障 | 计划次数 | 实际注入 | 状态保留 | 恢复后完整完成 |
| --- | --- | --- | --- | --- |
| agent-crash | 0 | 0 | 0 | 0 |
| mcp-restart | 0 | 0 | 0 | 0 |
| api-interruption | 0 | 0 | 0 | 0 |

Agent 崩溃在文件效果已落盘、原生工具结果尚未落盘时强杀真实进程，再打开同一 Session。MCP 在请求处理中退出真实 stdio 子进程，再由原生客户端重连。API 故障通过转发真实 DeepSeek 请求的本地代理截断一次响应流。脚本使用原有审批界面回调，不直接批准控制器状态。

每个失败、超时、未注入或缺失运行都保留在计划分母中。各 10 次仅代表本轮观测；状态保留与最终完成分别计数。

## 用量

模型响应记录 774 条；已知输入（含缓存）5991024 tokens，输出 125765 tokens。按 Pi 模型目录估算的已知费用约 USD 0.5575。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。

## 常见工具错误

- 65 次：complete_plan_item: No successful evidence for referenced call in this plan item
- 10 次：bash: User denied or dismissed tool approval
- 5 次：complete_plan_item: Validation failed for tool "complete_plan_item":
- 3 次：run_check: User denied or dismissed tool approval
- 2 次：start_plan_item: Start the first pending plan item; continue a running item without restarting it
- 1 次：powershell: User denied or dismissed tool approval

## 逐项结果

| ID | 完整通过 | 代码测试 | 阶段 |
| --- | --- | --- | --- |
| [coding-49](https://leetcode.cn/problems/group-anagrams/) | 通过 | 5/5 | completed |
| [coding-128](https://leetcode.cn/problems/longest-consecutive-sequence/) | 通过 | 6/6 | completed |
| [coding-11](https://leetcode.cn/problems/container-with-most-water/) | 通过 | 6/6 | completed |
| [coding-15](https://leetcode.cn/problems/3sum/) | 通过 | 6/6 | completed |
| [coding-3](https://leetcode.cn/problems/longest-substring-without-repeating-characters/) | 通过 | 6/6 | completed |
| [coding-438](https://leetcode.cn/problems/find-all-anagrams-in-a-string/) | 通过 | 6/6 | completed |
| [coding-560](https://leetcode.cn/problems/subarray-sum-equals-k/) | 未通过 | 0/6 | — |
| [coding-53](https://leetcode.cn/problems/maximum-subarray/) | 通过 | 6/6 | completed |
| [coding-56](https://leetcode.cn/problems/merge-intervals/) | 通过 | 5/5 | completed |
| [coding-189](https://leetcode.cn/problems/rotate-array/) | 通过 | 5/5 | completed |
| [coding-238](https://leetcode.cn/problems/product-of-array-except-self/) | 通过 | 5/5 | completed |
| [coding-73](https://leetcode.cn/problems/set-matrix-zeroes/) | 未通过 | 0/5 | — |
| [coding-54](https://leetcode.cn/problems/spiral-matrix/) | 未通过 | 0/5 | — |
| [coding-48](https://leetcode.cn/problems/rotate-image/) | 通过 | 4/4 | completed |
| [coding-240](https://leetcode.cn/problems/search-a-2d-matrix-ii/) | 未通过 | 0/5 | — |
| [coding-2](https://leetcode.cn/problems/add-two-numbers/) | 通过 | 5/5 | completed |
| [coding-19](https://leetcode.cn/problems/remove-nth-node-from-end-of-list/) | 通过 | 5/5 | completed |
| [coding-24](https://leetcode.cn/problems/swap-nodes-in-pairs/) | 通过 | 5/5 | completed |
| [coding-98](https://leetcode.cn/problems/validate-binary-search-tree/) | 通过 | 5/5 | completed |
| [coding-102](https://leetcode.cn/problems/binary-tree-level-order-traversal/) | 未通过 | 0/5 | — |
| [coding-105](https://leetcode.cn/problems/construct-binary-tree-from-preorder-and-inorder-traversal/) | 通过 | 5/5 | completed |
| [coding-200](https://leetcode.cn/problems/number-of-islands/) | 未通过 | 0/5 | — |
| [coding-207](https://leetcode.cn/problems/course-schedule/) | 通过 | 5/5 | completed |
| [coding-46](https://leetcode.cn/problems/permutations/) | 通过 | 4/4 | completed |
| [coding-78](https://leetcode.cn/problems/subsets/) | 通过 | 5/5 | completed |
| [coding-39](https://leetcode.cn/problems/combination-sum/) | 通过 | 5/5 | completed |
| [coding-79](https://leetcode.cn/problems/word-search/) | 未通过 | 0/5 | — |
| [coding-33](https://leetcode.cn/problems/search-in-rotated-sorted-array/) | 未通过 | 0/6 | — |
| [coding-215](https://leetcode.cn/problems/kth-largest-element-in-an-array/) | 通过 | 5/5 | completed |
| [coding-322](https://leetcode.cn/problems/coin-change/) | 通过 | 6/6 | completed |
| [coding-42](https://leetcode.cn/problems/trapping-rain-water/) | 通过 | 6/6 | completed |
| [coding-239](https://leetcode.cn/problems/sliding-window-maximum/) | 通过 | 6/6 | completed |
| [coding-76](https://leetcode.cn/problems/minimum-window-substring/) | 通过 | 6/6 | completed |
| [coding-23](https://leetcode.cn/problems/merge-k-sorted-lists/) | 通过 | 5/5 | completed |
| [coding-25](https://leetcode.cn/problems/reverse-nodes-in-k-group/) | 通过 | 5/5 | completed |
| [coding-124](https://leetcode.cn/problems/binary-tree-maximum-path-sum/) | 未通过 | 0/6 | — |
| [coding-84](https://leetcode.cn/problems/largest-rectangle-in-histogram/) | 未通过 | 0/6 | — |
| [coding-4](https://leetcode.cn/problems/median-of-two-sorted-arrays/) | 未通过 | 0/6 | — |
| [coding-295](https://leetcode.cn/problems/find-median-from-data-stream/) | 通过 | 4/4 | completed |
| [coding-32](https://leetcode.cn/problems/longest-valid-parentheses/) | 通过 | 6/6 | completed |

完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。
