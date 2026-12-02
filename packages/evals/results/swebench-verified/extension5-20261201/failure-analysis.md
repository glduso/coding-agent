# 本轮未通过项与环境问题

## mwaskom__seaborn-3069：修复不完整

- 官方结果：`resolved=false`，补丁正常应用，无 Harness 基础设施错误标记。
- 两项目标测试 `test_nominal_x_axis_tweaks`、`test_nominal_y_axis_tweaks` 均失败；94 项必须保持通过的测试全部通过。
- Issue 明确要求分类轴从首尾刻度各扩展 0.5。Agent 增加了分类轴识别、关闭网格和 y 轴反转，但没有用类别数量设置默认边界；没有显式限制时，传给轴的仍是 `(None, None)`，保留了不符合要求的默认自动范围。
- 官方测试要求 x 范围 `(-0.5, 2.5)`、y 范围 `(2.5, -0.5)`，实际边界不符。详细数值见官方 `test_output.txt`。
- 本次补丁只修改两个源文件，没有新增针对三个明确要求的回归测试。
- Agent 使用完 100 次工具预算，最终任务状态为 `executing`，没有完成 `finish_task`。这是有效的预算耗尽结果，不作重跑。
- 标准补丁对照在相同官方环境中 `resolved=true`，目标测试 2/2、回归测试 94/94 通过，确认上述目标测试可正常判分。

对照来源：`gold-controls.json`；模型与标准补丁日志分别在 `logs/run_evaluation/extension5-20261201-lf/deepseek-flash/mwaskom__seaborn-3069/` 和 `logs/run_evaluation/extension5-20261201-seaborn-gold-lf/gold/mwaskom__seaborn-3069/`。

## psf__requests-1724：网络与证书环境阻塞

- Agent 正常完成任务；原始官方结果为 `resolved=false`，`infra_failure=false`。
- Agent 的 6 项 FAIL_TO_PASS 全部通过；79 项 PASS_TO_PASS 中 78 项通过，`test_mixed_case_scheme_acceptable` 因 `SSLError: CERTIFICATE_VERIFY_FAILED` 失败。
- 标准补丁也 `resolved=false`，同一测试发生相同证书错误；另外三项网络测试发生 HTTP 502 或响应无法解析为 JSON。
- 模型和标准补丁的完整失败集合并不完全相同，反映了网络测试的不稳定性。保留两份原始官方结果，本轮暂列为环境阻塞，不计作已通过，也不据此认定 Agent 编码失败。
- 本轮没有关闭 TLS 校验、跳过测试、改断言或修改补丁来取得通过。

对照来源：`gold-controls.json`；模型与标准补丁日志分别在 `logs/run_evaluation/extension5-20261201-lf/deepseek-flash/psf__requests-1724/` 和 `logs/run_evaluation/extension5-20261201-requests-gold-lf/gold/psf__requests-1724/`。

## scikit-learn__scikit-learn-12585：模型启动前的路径准备故障

最初在长目录解包源码时触发 Windows 路径长度限制，此时尚无 `job.json`、模型请求、Session 或模型补丁。随后保持相同题号、运行器、模型和预算，在项目下较短的 `.task-tools/swe12585-20261201` 目录准备并运行一次模型。

原始失败与部分解包目录保留；成功运行导入后，`scikit-learn__scikit-learn-12585/preparation-recovery.json` 指向实际工作目录与协议。Session 和 Trace 保持在该短目录中，报告按记录路径核验。本项环境准备恢复不增加模型尝试次数。

最终官方判分：`resolved=true`，1 项目标测试、22 项回归测试全部通过。

## 补丁收集的附带问题

scikit-learn 的原始补丁包含测试运行时改变的 `__pycache__/*.pyc` 二进制缓存。原因是准备器为了保留官方镜像的编译产物，建立私有基线时强制索引了忽略文件，之后差异收集也包含这些文件。这属于评测补丁打包问题，不能据此认定 Agent 主动修改了缓存。

本轮官方补丁正常应用并通过，未清洗或替换这份已判分补丁。后续收集补丁时应排除运行时缓存，同时保留执行测试所需的编译依赖。本轮原始记录完整保留。
