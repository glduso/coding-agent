# SWE-bench Verified 累计评测（排除 Django）

模型：deepseek-flash；保留历史 10 题，本轮新增 5 题，共 15 道不同任务。
官方通过 12 题，未解决 2 题，环境受阻 1 题，尚无有效判分 0 题。

本轮 Seaborn 的标准补丁对照通过，确认是 Agent 修复不完整；Requests 的标准补丁也受证书和网络问题影响，单列环境阻塞。详见[本轮问题分析](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/extension5-20261201/failure-analysis.md)。

| 题号 | 结果 | 批次 |
| --- | --- | --- |
| psf__requests-1142 | 通过 | 历史保留 |
| pytest-dev__pytest-10081 | 通过 | 历史保留 |
| sympy__sympy-12096 | 通过 | 历史保留 |
| scikit-learn__scikit-learn-11310 | 通过 | 历史保留 |
| astropy__astropy-14309 | 通过 | 历史保留 |
| matplotlib__matplotlib-13989 | 通过 | 历史保留 |
| pallets__flask-5014 | 通过 | 历史保留 |
| pydata__xarray-4075 | 通过 | 历史保留 |
| pylint-dev__pylint-4970 | 未解决 | 历史保留 |
| sphinx-doc__sphinx-10323 | 通过 | 历史保留 |
| mwaskom__seaborn-3069 | 未解决 | 本轮新增 |
| psf__requests-1724 | 环境受阻 | 本轮新增 |
| pytest-dev__pytest-5262 | 通过 | 本轮新增 |
| sympy__sympy-12481 | 通过 | 本轮新增 |
| scikit-learn__scikit-learn-12585 | 通过 | 本轮新增 |

原有 10 题保留，包括未通过的 Pylint；本轮只实际运行新增 5 题。并非 15 题统一重跑。
每题一次模型运行；不根据结果换题。模型预算与上一批一致：deepseek-flash、thinking off、100 次工具、10 分钟、最多 4 次 prompt；官方 Harness 5.0.2。
题目取自冻结数据，使用完整原始 Issue。包装说明为中文，原始 Issue 保留英文。Agent 无法访问标准补丁和隐藏测试。
这是固定选取的少量任务，不能外推为完整 SWE-bench Verified 500 题成绩。

批次报告：[pilot5-20261201](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/pilot5-20261201/report.md)
批次报告：[extension6-20261201](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/extension6-20261201/report.md)
批次报告：[extension5-20261201](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/extension5-20261201/report.md)
