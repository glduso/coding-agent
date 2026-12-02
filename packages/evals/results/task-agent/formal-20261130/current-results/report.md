# Task Agent 真实模型评测报告

统计范围：已完成的 40 道编码题和 10 个工具场景。故障恢复已按用户要求暂停，其部分记录保留在原批次目录，不计入本快照成绩。

本轮完整编码流程未通过的 8 项中，7 项（49、3、73、24、102、25、4）在意图分类阶段没有建立任务，代码保持占位实现；第 2 题代码通过 5/5 测试，但未完成计划收尾。工具场景 10/10 通过，但运行仍有较多计划证据引用错误：144 次无法找到对应成功调用，另有 14 次 complete_plan_item 参数校验失败。

模型：deepseek-flash。已有结果：50/50；批次完成。协议创建时间：2026-11-30T03:20:49.426Z（UTC）。

本轮使用固定 Hot100 题单与自行编写的本地测试，统一为 TypeScript solve(input) 的 JSON 接口；链表、树以数组编码。结果不是力扣官方 AC，也不证明所有复杂度和原生指针操作约束均满足。

## 编码与工具

| 指标 | 结果 |
| --- | --- |
| 算法代码通过本地测试 | 33/40 (82.5%) |
| 编码任务完整完成（含计划、证据与最终验证） | 32/40 (80.0%) |
| MEDIUM：代码测试 / 完整完成 | 25/30 (83.3%) / 24/30 (80.0%) |
| HARD：代码测试 / 完整完成 | 8/10 (80.0%) / 8/10 (80.0%) |
| 定向工具场景通过 | 10/10 (100.0%) |
| 记录的工具结果为错误 | 196/1202 (16.3%) |
| 被权限拒绝的调用 | 23 |

工具场景按实际结果和权限判断，允许多种合理的读取/搜索路径。调用成功率不等于工具选择正确率；错误可能来自参数、计划证据、被拒绝的权限、预期故障或失败测试。
本轮 7 个编码运行未建立任务，仍计入失败；具体意图分类决策保存在 summary.json 的 intentFailures 中。

## 故障恢复

| 故障 | 计划次数 | 实际注入 | 状态保留 | 恢复后完整完成 |
| --- | --- | --- | --- | --- |
| agent-crash | 0 | 0 | 0 | 0 |
| mcp-restart | 0 | 0 | 0 | 0 |
| api-interruption | 0 | 0 | 0 | 0 |

Agent 崩溃在文件效果已落盘、原生工具结果尚未落盘时强杀真实进程，再打开同一 Session。MCP 在请求处理中退出真实 stdio 子进程，再由原生客户端重连。API 故障通过转发真实 DeepSeek 请求的本地代理截断一次响应流。脚本使用原有审批界面回调，不直接批准控制器状态。

每个失败、超时、未注入或缺失运行都保留在计划分母中。各 10 次仅代表本轮观测；状态保留与最终完成分别计数。

## 用量

模型响应记录 1202 条；已知输入（含缓存）10707578 tokens，输出 178435 tokens。按 Pi 模型目录估算的已知费用约 USD 0.8094。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。

## 常见工具错误

- 144 次：complete_plan_item: No successful evidence for referenced call in this plan item
- 18 次：bash: User denied or dismissed tool approval
- 14 次：complete_plan_item: Validation failed for tool "complete_plan_item":
- 4 次：ls: Operation aborted
- 4 次：start_plan_item: Start the first pending plan item; continue a running item without restarting it
- 3 次：grep: Operation aborted
- 2 次：powershell: User denied or dismissed tool approval
- 2 次：run_check: User denied or dismissed tool approval
- 1 次：read: Operation aborted
- 1 次：run_check: Verification failed:
- 1 次：complete_plan_item: Plan item is not running
- 1 次：read: Offset 18 is beyond end of file (17 lines total)

## 逐项结果

| ID | 完整通过 | 代码测试 | 阶段 |
| --- | --- | --- | --- |
| [coding-49](https://leetcode.cn/problems/group-anagrams/) | 未通过 | 0/5 | — |
| [coding-128](https://leetcode.cn/problems/longest-consecutive-sequence/) | 通过 | 6/6 | completed |
| [coding-11](https://leetcode.cn/problems/container-with-most-water/) | 通过 | 6/6 | completed |
| [coding-15](https://leetcode.cn/problems/3sum/) | 通过 | 6/6 | completed |
| [coding-3](https://leetcode.cn/problems/longest-substring-without-repeating-characters/) | 未通过 | 0/6 | — |
| [coding-438](https://leetcode.cn/problems/find-all-anagrams-in-a-string/) | 通过 | 6/6 | completed |
| [coding-560](https://leetcode.cn/problems/subarray-sum-equals-k/) | 通过 | 6/6 | completed |
| [coding-53](https://leetcode.cn/problems/maximum-subarray/) | 通过 | 6/6 | completed |
| [coding-56](https://leetcode.cn/problems/merge-intervals/) | 通过 | 5/5 | completed |
| [coding-189](https://leetcode.cn/problems/rotate-array/) | 通过 | 5/5 | completed |
| [coding-238](https://leetcode.cn/problems/product-of-array-except-self/) | 通过 | 5/5 | completed |
| [coding-73](https://leetcode.cn/problems/set-matrix-zeroes/) | 未通过 | 0/5 | — |
| [coding-54](https://leetcode.cn/problems/spiral-matrix/) | 通过 | 5/5 | completed |
| [coding-48](https://leetcode.cn/problems/rotate-image/) | 通过 | 4/4 | completed |
| [coding-240](https://leetcode.cn/problems/search-a-2d-matrix-ii/) | 通过 | 5/5 | completed |
| [coding-2](https://leetcode.cn/problems/add-two-numbers/) | 未通过 | 5/5 | executing |
| [coding-19](https://leetcode.cn/problems/remove-nth-node-from-end-of-list/) | 通过 | 5/5 | completed |
| [coding-24](https://leetcode.cn/problems/swap-nodes-in-pairs/) | 未通过 | 0/5 | — |
| [coding-98](https://leetcode.cn/problems/validate-binary-search-tree/) | 通过 | 5/5 | completed |
| [coding-102](https://leetcode.cn/problems/binary-tree-level-order-traversal/) | 未通过 | 0/5 | — |
| [coding-105](https://leetcode.cn/problems/construct-binary-tree-from-preorder-and-inorder-traversal/) | 通过 | 5/5 | completed |
| [coding-200](https://leetcode.cn/problems/number-of-islands/) | 通过 | 5/5 | completed |
| [coding-207](https://leetcode.cn/problems/course-schedule/) | 通过 | 5/5 | completed |
| [coding-46](https://leetcode.cn/problems/permutations/) | 通过 | 4/4 | completed |
| [coding-78](https://leetcode.cn/problems/subsets/) | 通过 | 5/5 | completed |
| [coding-39](https://leetcode.cn/problems/combination-sum/) | 通过 | 5/5 | completed |
| [coding-79](https://leetcode.cn/problems/word-search/) | 通过 | 5/5 | completed |
| [coding-33](https://leetcode.cn/problems/search-in-rotated-sorted-array/) | 通过 | 6/6 | completed |
| [coding-215](https://leetcode.cn/problems/kth-largest-element-in-an-array/) | 通过 | 5/5 | completed |
| [coding-322](https://leetcode.cn/problems/coin-change/) | 通过 | 6/6 | completed |
| [coding-42](https://leetcode.cn/problems/trapping-rain-water/) | 通过 | 6/6 | completed |
| [coding-239](https://leetcode.cn/problems/sliding-window-maximum/) | 通过 | 6/6 | completed |
| [coding-76](https://leetcode.cn/problems/minimum-window-substring/) | 通过 | 6/6 | completed |
| [coding-23](https://leetcode.cn/problems/merge-k-sorted-lists/) | 通过 | 5/5 | completed |
| [coding-25](https://leetcode.cn/problems/reverse-nodes-in-k-group/) | 未通过 | 0/5 | — |
| [coding-124](https://leetcode.cn/problems/binary-tree-maximum-path-sum/) | 通过 | 6/6 | completed |
| [coding-84](https://leetcode.cn/problems/largest-rectangle-in-histogram/) | 通过 | 6/6 | completed |
| [coding-4](https://leetcode.cn/problems/median-of-two-sorted-arrays/) | 未通过 | 0/6 | — |
| [coding-295](https://leetcode.cn/problems/find-median-from-data-stream/) | 通过 | 4/4 | completed |
| [coding-32](https://leetcode.cn/problems/longest-valid-parentheses/) | 通过 | 6/6 | completed |
| tools-read-explain | 通过 | — | — |
| tools-find-file | 通过 | — | — |
| tools-grep-symbol | 通过 | — | — |
| tools-edit-existing | 通过 | — | completed |
| tools-create-file | 通过 | — | completed |
| tools-reproduce-fix | 通过 | — | completed |
| tools-deny-external-read | 通过 | — | — |
| tools-skill-read | 通过 | — | — |
| tools-mcp-resource | 通过 | — | — |
| tools-mcp-tool | 通过 | — | completed |

完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。
