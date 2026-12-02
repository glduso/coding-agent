# SWE-bench Verified 合并评测（排除 Django）

模型：deepseek-flash；保留历史 4 题，新增 6 题，共 10 道不同任务。
确认通过 9 题，未解决 1 题，环境受阻 0 题，尚无有效判分 0 题。

| 题号 | 结果 | 任务状态 | 批次 |
| --- | --- | --- | --- |
| psf__requests-1142 | 通过 | completed | 历史保留 |
| pytest-dev__pytest-10081 | 通过 | completed | 历史保留 |
| sympy__sympy-12096 | 通过 | completed | 历史保留 |
| scikit-learn__scikit-learn-11310 | 通过 | completed | 历史保留 |
| astropy__astropy-14309 | 通过 | completed | 新增实测 |
| matplotlib__matplotlib-13989 | 通过 | completed | 新增实测 |
| pallets__flask-5014 | 通过 | completed | 新增实测 |
| pydata__xarray-4075 | 通过 | completed | 新增实测 |
| pylint-dev__pylint-4970 | 未解决 | completed | 新增实测 |
| sphinx-doc__sphinx-10323 | 通过 | completed | 新增实测 |

这是两批结果的合并，不是十题统一重跑。Django 根据用户要求排除，原始日志和标准补丁对照仍留在历史目录。
新增题号在模型调用前固定；失败和环境问题不以其他题目替换。少量低难度试跑不能代表完整 500 题表现。
历史批次：[报告](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/pilot5-20261201/report.md)
新增批次：[报告](D:/AI智能体开发/实习项目/项目7/pi-main/packages/evals/.eval/swebench-verified/extension6-20261201/report.md)

Pylint-4970 的标准补丁对照通过。模型补丁仍输出汇总行，官方要求无输出；详见新增批次中的 pylint-failure-analysis.md。
