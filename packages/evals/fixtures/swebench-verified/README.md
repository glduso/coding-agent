# SWE-bench Verified 独立评测集

已建立官方 `test` 分割的完整 500 题，覆盖 12 个 Python 仓库。数据准备、Agent 推理和官方判分分开执行。

来源：[官方数据集](https://huggingface.co/datasets/SWE-bench/SWE-bench_Verified)。固定 revision：`78f471bf655a3137b2e8a75af1501690ec009ec3`。数据卡原文见 `SOURCE_README.md`，下载地址、准备时间、各文件 SHA256、字节数、仓库分布和完整有序题号见 `manifest.json`。保留官方顺序，不筛选成功率高的题。

## 文件与输入边界

| 文件 | 用途 |
| --- | --- |
| `source.parquet` | 固定版本的官方原始数据 |
| `agent-input.jsonl` | 500 条 Agent 输入，严格仅包含 `instance_id`、`repo`、`base_commit`、`problem_statement` |
| `reference.jsonl` | 完整官方记录，供评测控制器和判分器使用 |
| `manifest.json` | 数据身份、顺序、完整性校验和分布 |

题面完整保留原始英语文本，不摘要或翻译；不是力扣函数实现任务，不统一转换成 C++。后续每题应在指定仓库的 `base_commit` 上修改代码、输出 Git patch。

`reference.jsonl` 保留标准 `patch`、`test_patch`、`FAIL_TO_PASS`、`PASS_TO_PASS`、`hints_text`、环境提交，以及本次官方格式中的 `image`、`eval_script`、`eval_type`、`log_parser` 等字段。两个测试列表在这个版本中是数组，不能按历史数据卡的 JSON 字符串处理。此阶段只保存这些字段，不执行数据集中的脚本。

加载 Agent 输入时不会读取参考补丁。默认不提供 hints，也不提供验收测试名称或官方测试补丁。文件分开不是访问隔离：后续 runner 必须只把待修复仓库和任务输入放入隔离工作区，不挂载本 fixtures 目录；参考答案、验收脚本及评测 Session 都留在 Agent 无法访问的位置。

## 离线校验

在仓库根目录运行（仅需项目已有 Node，不需要模型 key）：

```powershell
node packages/evals/src/swebench/cli.ts
```

该命令检查四个数据文件的字节数及 SHA256，以及完整题号顺序与条数，只输出数据摘要，不运行模型或任何题目测试。加载接口：`packages/evals/src/swebench/dataset.ts` 中的 `loadSwebenchTasks()`。

离线回归测试：

```powershell
cd packages/evals
node ../../node_modules/vitest/dist/cli.js --config vitest.test.config.ts --run test/swebench-dataset.test.ts
```

## 重建数据

准备脚本使用 Python 和 `pyarrow`（本次使用 25.0.1），不增加项目 npm 依赖。脚本固定上述官方 revision，不自动跟随 main。

```powershell
# 使用已保存的官方 Parquet 离线重建派生文件和 manifest
python packages/evals/scripts/prepare-swebench-verified.py

# 需要重新获取源数据时显式下载同一个固定 revision
python packages/evals/scripts/prepare-swebench-verified.py --download
```

重建时会更新准备时间；题目数据内容和顺序应保持一致。

## 后续评测接入

专用 `src/swebench/pilot.ts` 已接入原有 Task Agent 运行时和 Trace，使用 `deepseek-flash`、每题一次、100 次工具调用、10 分钟、最多 4 次 prompt。新运行排除 Django；不传题单时使用原先的四道非 Django 题。运行前确认 Docker Linux 引擎、Git、Python、模型环境变量可用。需要全新输出目录：

```powershell
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/swebench/pilot.ts packages/evals/.eval/swebench-verified/my-pilot

# 固定新增六题，第三个位置参数为题单 JSON
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/swebench/pilot.ts packages/evals/.eval/swebench-verified/my-extension6 packages/evals/fixtures/swebench-verified/cohorts/extension6-20261201.json
```

这会发起真实、计费的模型请求。Agent 使用原生读写工具处理独立仓库目录，计划经正常 UI 回调批准。run_check 只批准外部控制器持有的包装器，在无网络容器内运行命令；容器仅挂载该题仓库，不挂载参考答案、日志、Docker socket 或模型密钥。仓库从官方镜像按 base_commit 导出，不包含 Git 历史。宿主机独立 Git index 保存基线并导出补丁，不需要创建提交。

运行器同步完成 Python 解包、编译扩展准备及基线索引后，才启动模型。Windows 文件符号链接按原始文件内容物化，并记录清单；Unicode 路径由 Python 处理。容器设置 `PYTHONPATH=/testbed`，本地验证使用修改后的源码。已缓存镜像直接使用并记录 digest，避免无必要的 registry 再查询失败。推理源码快照保存在 runner-source，之后的准备流程修复不覆盖历史快照。

之后交给固定版本 5.0.2 的 [官方 SWE-bench Harness](https://www.swebench.com/SWE-bench/guides/evaluation/) 在独立容器中判分。安装在专用 Python 环境后，用该环境的 Python 运行：

```powershell
python packages/evals/scripts/grade-swebench-pilot.py packages/evals/.eval/swebench-verified/my-pilot
```

Windows 入口只适配 `Path.write_text` 写入 LF，防止传给 Linux 的官方 patch.diff、eval.sh 被转为 CRLF；不修改官方测试、解析器或判分逻辑。判分 run_id 带 `-lf` 后缀；首轮未适配换行的日志保留供诊断，不能作为能力评分。推理完成状态和官方 resolved 必须分开报告。

对因环境失效而重做的题，必须保留原尝试、明确作废原因，并用新的判分 ID；不能复用旧补丁的缓存。`--run-id` 和 `--instance-ids` 支持只判指定题，`grading-sources.json` 保存每题实际采用的官方判分来源。汇总：

```powershell
node packages/evals/src/swebench/report.ts packages/evals/.eval/swebench-verified/my-pilot
```

产物放到 `packages/evals/.eval/swebench-verified/<run-id>/`，保留 protocol、模型配置、完整 prompt、镜像 digest、Session、Trace、审批记录、usage、预测补丁和官方判分结果。基础设施错误保留在 observations 中，不能作为编码失败或通过来报告。

与力扣的数据、题目工作区及结果分开；只复用其成熟 runtime 的组装与 UI 适配。原有力扣数据与结果不变。历史首轮包含 Django，按用户要求保留历史但从当前队列排除。新增六题为 Astropy-14309、Matplotlib-13989、Flask-5014、Xarray-4075、Pylint-4970、Sphinx-10323；与原先四道已通过的题合计十道不同任务。两批使用各自的协议、源码快照和结果，不将历史结果冒充新一轮实测。
