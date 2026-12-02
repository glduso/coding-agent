# Task Agent 真实模型评测报告

本批为 C++ 首次试跑，固定题单前 10 道 Medium，每题一次；不是随机抽样，不覆盖 Hard、链表、树和设计类。使用真实 DeepSeek、官方完整中文题面及 C++ 模板、GCC C++17。没有运行故障恢复，没有在试跑中修改实现或择优重跑。

本地验收 57/57；完整任务 10/10；工具结果 237 条，其中错误 14 条。完整题面读取 10/10，官方 C++ 模板提供 10/10，公开测试不变 10/10。

模型：deepseek-flash。已有结果：10/10；批次完成。协议创建时间：2026-12-01T07:16:22.891Z（UTC）。

本轮按力扣官方 C++17 函数／类入口执行。测试器在外部转换 JSON 数据，提供 ListNode／TreeNode，并检查 void 函数修改后的输入。验收仍为有限本地用例，不是力扣官方 AC，也不证明全部复杂度或节点身份要求。
题面版本：力扣官方完整题面（原始 HTML、全部官方示例、约束、进阶要求和图片链接）及官方语言模板，另附测试调用说明。没有提交到力扣官方判题。

## 编码与工具

| 指标 | 结果 |
| --- | --- |
| 算法代码通过本地测试 | 10/10 (100.0%) |
| 编码任务完整完成（含计划、证据与最终验证） | 10/10 (100.0%) |
| MEDIUM：代码测试 / 完整完成 | 10/10 (100.0%) / 10/10 (100.0%) |
| HARD：代码测试 / 完整完成 | 0/0 / 0/0 |
| 定向工具场景通过 | 0/0 |
| 记录的工具结果为错误 | 14/237 (5.9%) |
| 被权限拒绝的调用 | 7 |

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

模型响应记录 227 条；已知输入（含缓存）2151755 tokens，输出 34545 tokens。按 Pi 模型目录估算的已知费用约 USD 0.1960。故障期间未返回的计费用量可能缺失，以 DeepSeek 账单为准。

## 常见工具错误

- 7 次：complete_plan_item: No successful evidence for referenced call in this plan item
- 6 次：bash: User denied or dismissed tool approval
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

完整证据见每个运行目录中的 Session JSONL、approvals.jsonl、usage.jsonl、result.json；恢复运行另有故障标记和检查点。公开测试与独立验收测试分开，但本机执行不构成恶意代码安全沙箱。
## 试跑发现与建议

1. C++ 链路在本批正常：10/10 最终编译、官方方法签名调用和本地独立验收通过；第 189 题按 void 引用参数检查了原地修改。无编译、执行或 API 错误记录。
2. 计划证据仍有 7 次无效引用：包括 write:solution.cpp、write、write:0、call_3 等说明文字／猜测值，也包括当前项中没有成功证据的调用 ID。已有 read_task_state.availableEvidence 并未完全消除该错误。建议下一步让成功工具结果直接附带可引用 ID，并在完成计划项前明确读取、选择当前项证据；先做小范围回归再扩大题单。
3. 评测权限边界没有充分传达：7 次 Shell 请求被固定审批脚本拒绝（Bash 6 次、PowerShell 1 次），用途主要是 git status/diff、文件哈希、目录及签名检查，而非编译失败。其中一次 Bash 被拒后又尝试 PowerShell。建议在评测专属提示中明确只允许给定 public-tests.mjs 验证命令，文件完整性由宿主独立核验；查看源码与目录使用已有只读工具，避免额外 git／哈希步骤。
4. 本批均为既定题单前 10 道 Medium，未覆盖 Hard、链表、树、设计类。57 个本地用例通过不代表官方 AC；若要继续检查 C++ 转换，应优先补这些尚未覆盖的类型。

本批未修改产品或评测源码，未择优重跑。冻结源码哈希无变化，公开测试文件 10/10 保持不变，生成产物中未发现 API key。原始过程证据见 audit.json 与各题 Session／approvals.jsonl。
