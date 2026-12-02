# SWE-bench Verified 当前题单（Requests-1724 已替换）

当前 15 道不同任务：通过 13，未解决 2，环境阻塞 0，尚无有效判分 0。
保留历史 13 题，本轮新增两个模型运行：Seaborn-3069 以 200 次工具上限独立重测；Astropy-14995 以 100 次上限替换 Requests-1724。

| 题号 | 结果 | 工具上限 | 记录来源 |
| --- | --- | --- | --- |
| psf__requests-1142 | 通过 | 100 | 历史保留 |
| pytest-dev__pytest-10081 | 通过 | 100 | 历史保留 |
| sympy__sympy-12096 | 通过 | 100 | 历史保留 |
| scikit-learn__scikit-learn-11310 | 通过 | 100 | 历史保留 |
| astropy__astropy-14309 | 通过 | 100 | 历史保留 |
| matplotlib__matplotlib-13989 | 通过 | 100 | 历史保留 |
| pallets__flask-5014 | 通过 | 100 | 历史保留 |
| pydata__xarray-4075 | 通过 | 100 | 历史保留 |
| pylint-dev__pylint-4970 | 未解决 | 100 | 历史保留 |
| sphinx-doc__sphinx-10323 | 通过 | 100 | 历史保留 |
| pytest-dev__pytest-5262 | 通过 | 100 | 历史保留 |
| sympy__sympy-12481 | 通过 | 100 | 历史保留 |
| scikit-learn__scikit-learn-12585 | 通过 | 100 | 历史保留 |
| mwaskom__seaborn-3069 | 未解决 | 200 | 提高预算重测 |
| astropy__astropy-14995 | 通过 | 100 | 替换新题 |

## Seaborn 两次运行对照

| 运行 | 工具上限 | 实际工具调用 | 任务状态 | 官方判分 |
| --- | --- | --- | --- | --- |
| 历史首次 | 100 | 100 | executing | 未解决 |
| 本轮重测 | 200 | 150 | completed | 未解决 |

两次均从原始提交开始，重测没有使用历史补丁、失败分析或隐藏测试。时间上限仍为 10 分钟，最多 4 次 prompt，模型仍为 deepseek-flash、thinking off。
两次是独立模型轨迹，结果差异不能单独归因为工具预算变化。原始 100 次失败仍保留；当前题单选用用户指定的 200 次重测结果，不是选择两次中的最佳结果。

## 统计口径

当前题单采用保留的 13 题、Seaborn 的 200 次预算重测和新替换题的结果；原 Seaborn 100 次失败与 Requests 原始结果保持不变并单列历史。这是混合预算的最新结果，不能当作统一预算的一次通过率。
当前 14 题使用 100 次工具上限，Seaborn 单题使用 200 次。Requests-1724 不在当前统计中，其证书/网络阻塞结果仍保留在历史目录；Django 继续排除。
本轮不重新运行其余 13 题，不能把当前表理解为统一预算、每题首次尝试的完整基准成绩。

本轮报告：[seaborn200-20261201](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/seaborn200-20261201/report.md)
本轮报告：[replacement-20261201](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/replacement-20261201/report.md)
历史当前 15 题报告：[保留原件](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/combined15-no-django-20261201/report.md)
