# Pylint-4970 未通过原因

Agent 的补丁在阈值不大于 0 时提前结束相似度计算，并停止发送重复代码诊断，但独立命令行仍输出汇总行：

```text
TOTAL lines=62 duplicates=0 percent=0.00
```

官方目标测试 `tests/checkers/unittest_similar.py::test_set_duplicate_lines_to_zero` 要求退出码为 0，且 `output.getvalue() == ""`，因此该输出导致验收失败。其余 17 个回归测试全部通过。

Agent 自建的同名测试反而断言上述汇总行应当出现，所以本地检查通过，仍未满足官方验收语义。官方验收恢复基线测试文件后应用官方测试补丁，没有采用 Agent 自建的断言判分。

本次保留原模型补丁与失败结果，不为提高通过率修复或重跑模型。官方标准补丁对照结果见 `gold-controls.json` 指向的 `gold/report.json`。

证据：`pylint-dev__pylint-4970/model.patch`；`logs/run_evaluation/extension6-20261201-lf/deepseek-flash/pylint-dev__pylint-4970/test_output.txt`。
