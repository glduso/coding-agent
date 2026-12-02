# SWE-bench Verified 当前 15 题最新记录

累计官方通过 14/15；13 题来自当前版本独立重测，Seaborn 与 Pylint 沿用各自最新运行。小规模固定选题，混合不同版本与重试，不能当作完整基准或统一首次通过率。

| 题号 | 官方判分 | Agent 状态 | 原始结果 |
| --- | --- | --- | --- |
| psf__requests-1142 | 通过 | completed | [结果](passed13-retest-20261202/psf__requests-1142/agent-result.json) |
| pytest-dev__pytest-10081 | 通过 | completed | [结果](passed13-retest-20261202/pytest-dev__pytest-10081/agent-result.json) |
| sympy__sympy-12096 | 通过 | completed | [结果](passed13-retest-20261202/sympy__sympy-12096/agent-result.json) |
| scikit-learn__scikit-learn-11310 | 通过 | completed | [结果](passed13-retest-20261202/scikit-learn__scikit-learn-11310/agent-result.json) |
| astropy__astropy-14309 | 通过 | completed | [结果](passed13-retest-20261202/astropy__astropy-14309/agent-result.json) |
| matplotlib__matplotlib-13989 | 通过 | completed | [结果](passed13-retest-20261202/matplotlib__matplotlib-13989/agent-result.json) |
| pallets__flask-5014 | 通过 | verifying | [结果](passed13-retest-20261202/pallets__flask-5014/agent-result.json) |
| pydata__xarray-4075 | 通过 | completed | [结果](passed13-retest-20261202/pydata__xarray-4075/agent-result.json) |
| pylint-dev__pylint-4970 | 未解决 | executing | [结果](guards-pylint-1201/pylint-dev__pylint-4970/agent-result.json) |
| sphinx-doc__sphinx-10323 | 通过 | completed | [结果](passed13-retest-20261202/sphinx-doc__sphinx-10323/agent-result.json) |
| pytest-dev__pytest-5262 | 通过 | completed | [结果](passed13-retest-20261202/pytest-dev__pytest-5262/agent-result.json) |
| sympy__sympy-12481 | 通过 | completed | [结果](passed13-retest-20261202/sympy__sympy-12481/agent-result.json) |
| scikit-learn__scikit-learn-12585 | 通过 | completed | [结果](short-path-12585-20261202/scikit-learn__scikit-learn-12585/agent-result.json) |
| mwaskom__seaborn-3069 | 通过 | verifying | [结果](replan-seaborn-run-1202/mwaskom__seaborn-3069/agent-result.json) |
| astropy__astropy-14995 | 通过 | completed | [结果](passed13-retest-20261202/astropy__astropy-14995/agent-result.json) |

Flask 与 Seaborn 的补丁官方通过，但均未完成完整任务流程。判分通过与任务结束分别统计。各目录下的 logs/run_evaluation 包含官方逐测试判分。
