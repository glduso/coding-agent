# Task Agent 真实模型评测报告

当前版本完整题单由两个互不重叠的复测批次组成：原失败 11 题与原成功 29 题，各题使用新 Session 独立运行一次。两批产品／评测源文件哈希、模型、题面、执行预算与验收协议一致，原 29 题批次因余额不足中断后，充值后整批从头重跑；本汇总仅使用充值后的整批结果，未逐题择优。故障恢复保持暂停。

模型：deepseek-flash。已有结果：40/40；批次完成。协议创建时间：2026-12-01T03:08:32.712Z（UTC）。

本轮使用固定 Hot100 题单与自行编写的本地测试，统一为 TypeScript solve(input) 的 JSON 接口；链表、树以数组编码。结果不是力扣官方 AC，也不证明所有复杂度和原生指针操作约束均满足。
题面版本：力扣官方完整题面（原始 HTML、全部官方示例、约束、进阶要求和图片链接）及 TypeScript 模板，另附 JSON 调用适配说明。没有提交到力扣官方判题。

## 编码与工具

| 指标 | 结果 |
| --- | --- |
| 算法代码通过本地测试 | 40/40 (100.0%) |
| 编码任务完整完成（含计划、证据与最终验证） | 40/40 (100.0%) |
| MEDIUM：代码测试 / 完整完成 | 30/30 (100.0%) / 30/30 (100.0%) |
| HARD：代码测试 / 完整完成 | 10/10 (100.0%) / 10/10 (100.0%) |
| 定向工具场景通过 | 0/0 |
| 记录的工具结果为错误 | 19/823 (2.3%) |
| 被权限拒绝的调用 | 10 |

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

模型响应记录 791 条；已知输入（含缓存）6155072 tokens，输出 130151 tokens。按 Pi 模型目录估算的已知费用约 USD 0.6340。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。

## 常见工具错误

- 9 次：bash: User denied or dismissed tool approval
- 9 次：complete_plan_item: No successful evidence for referenced call in this plan item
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
| [coding-560](https://leetcode.cn/problems/subarray-sum-equals-k/) | 通过 | 6/6 | completed |
| [coding-53](https://leetcode.cn/problems/maximum-subarray/) | 通过 | 6/6 | completed |
| [coding-56](https://leetcode.cn/problems/merge-intervals/) | 通过 | 5/5 | completed |
| [coding-189](https://leetcode.cn/problems/rotate-array/) | 通过 | 5/5 | completed |
| [coding-238](https://leetcode.cn/problems/product-of-array-except-self/) | 通过 | 5/5 | completed |
| [coding-73](https://leetcode.cn/problems/set-matrix-zeroes/) | 通过 | 5/5 | completed |
| [coding-54](https://leetcode.cn/problems/spiral-matrix/) | 通过 | 5/5 | completed |
| [coding-48](https://leetcode.cn/problems/rotate-image/) | 通过 | 4/4 | completed |
| [coding-240](https://leetcode.cn/problems/search-a-2d-matrix-ii/) | 通过 | 5/5 | completed |
| [coding-2](https://leetcode.cn/problems/add-two-numbers/) | 通过 | 5/5 | completed |
| [coding-19](https://leetcode.cn/problems/remove-nth-node-from-end-of-list/) | 通过 | 5/5 | completed |
| [coding-24](https://leetcode.cn/problems/swap-nodes-in-pairs/) | 通过 | 5/5 | completed |
| [coding-98](https://leetcode.cn/problems/validate-binary-search-tree/) | 通过 | 5/5 | completed |
| [coding-102](https://leetcode.cn/problems/binary-tree-level-order-traversal/) | 通过 | 5/5 | completed |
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
| [coding-25](https://leetcode.cn/problems/reverse-nodes-in-k-group/) | 通过 | 5/5 | completed |
| [coding-124](https://leetcode.cn/problems/binary-tree-maximum-path-sum/) | 通过 | 6/6 | completed |
| [coding-84](https://leetcode.cn/problems/largest-rectangle-in-histogram/) | 通过 | 6/6 | completed |
| [coding-4](https://leetcode.cn/problems/median-of-two-sorted-arrays/) | 通过 | 6/6 | completed |
| [coding-295](https://leetcode.cn/problems/find-median-from-data-stream/) | 通过 | 4/4 | completed |
| [coding-32](https://leetcode.cn/problems/longest-valid-parentheses/) | 通过 | 6/6 | completed |

完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。
