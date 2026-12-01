# Pi evals

Behavioral evals for Pi's coding agent, built with `vitest-evals`.

## File conventions

Eval definitions are flat under `evals/`:

- `*.docs.eval.ts` is a documentation-lift eval. `eval:docs` runs each case in isolated `without_docs` and `with_docs` containers and reports lift.
- Other `*.eval.ts` files are host evals. `eval:host` runs the smoke suite; `eval:audit` runs the documentation audit. They are ordinary vitest-evals suites, not paired comparisons.

Runner code lives in `src/`:

- `cli.ts` orchestrates a comparison
- `docker.ts` builds the two images, discovers cases, and runs one isolated arm
- `plan.ts` expands cases into `(case, variant, repetition)` tasks
- `report.ts` reads Vitest JSON, pairs arms, and computes lift
- `harness.ts` is the vitest-evals adapter

Eval suites and their fixtures live under `evals/`. Image build files live in `docker/`.

## Run evals

The host smoke eval, on-demand documentation audit, and documentation-lift evals need `PI_PROVIDER` and `PI_MODEL`.

```bash
PI_PROVIDER=openai-codex PI_MODEL=gpt-5.6-sol npm run eval -w packages/evals
```

That runs the host smoke eval, then the documentation comparison. The documentation audit remains explicit because it scans every documentation page. Extra CLI flags after `--` go to `eval:docs` only.

Host smoke only:

```bash
PI_PROVIDER=openai-codex PI_MODEL=gpt-5.6-sol npm run eval:host -w packages/evals
```

Documentation audit:

```bash
PI_PROVIDER=openai-codex PI_MODEL=gpt-5.6-sol \
  npm run eval:audit -w packages/evals
```

## Run documentation comparisons

From the repository root:

```bash
npm run eval:docs -w packages/evals -- \
  --provider openai-codex \
  --model gpt-5.6-sol
```

`PI_PROVIDER` and `PI_MODEL` provide the same defaults. Both values are required.

The default is one run per variant. Increase repetitions explicitly when measuring stability:

```bash
npm run eval:docs -w packages/evals -- \
  evals/extensions.docs.eval.ts \
  --runs-per-variant 5
```

`PI_EVAL_RUNS_PER_VARIANT=5` is equivalent. Vitest filters are applied during discovery:

```bash
npm run eval:docs -w packages/evals -- -t "adds the model"
```

The runner:

1. Mounts the repository ephemerally for a Docker build, packs the current workspace packages using the repository's consumer-install machinery, then creates separate `without_docs` and `with_docs` images from the staged runtime.
2. Discovers the selected cases in both images and requires identical cohorts.
3. Plans every `(case, variant, model, runNumber)` arm before execution.
4. Runs each arm in a fresh container. A failed or missing arm is recorded and the planned cohort continues.
5. Reads native Vitest JSON through `@vitest-evals/core/node` when a report exists.
6. Pairs exact arms and writes the comparison report. Blocked pairs withhold headline lift; the process exits nonzero.

Repetition order alternates by run number to reduce order bias.

## Documentation variants

`without_docs` omits the coding-agent `README.md`, `CHANGELOG.md`, `docs/`, and `examples/`, then removes the Pi documentation-routing section from the default system prompt.

`with_docs` includes those files and uses the unchanged default prompt.

Both variants install the same local workspace tarballs. Existing npm overrides ensure coding-agent's internal Pi dependencies also come from the current repository rather than the registry. Documentation and source files from internal dependency packages are removed symmetrically so they cannot act as alternate instructions. Startup validates the image allowlist and verifies that the installed coding-agent package resolves from `dist/`. Eval definitions, evaluator helpers, fixtures, and Vitest configuration are root-owned and unreadable after the harness permanently drops to an unprivileged UID. Each run receives a new home, agent directory, workspace, session directory, and container filesystem.

Documentation evals allow only `read`, `write`, `edit`, `grep`, `find`, and `ls` by default. They do not expose shell or web-search tools. Provider traffic still requires container network access, so Docker alone cannot prove that arbitrary code written by an agent never uses the network.

## Results

Each invocation creates an ignored `.eval/<timestamp>_<id>/` directory containing:

- `protocol.json`: model, image IDs, cases, tasks, and protocol digest.
- `expected-runs.json`: the complete planned cohort.
- `observations.jsonl`: normalized outcomes and telemetry.
- `tasks/*/vitest.json`: native JSON for each isolated arm.
- `<variant>/sessions/*/session.jsonl`: native Pi sessions.
- `report.json` and `report.txt`: paired comparisons.

A pair contributes to pass-rate lift only when both arms produce exactly one score. Missing, duplicate, skipped, pending, unscored, or errored arms block the pair. If any pair in an eval set is blocked, headline pass rates are withheld. Missing telemetry remains unavailable rather than being treated as zero.

The report flags no lift, negative deltas, saturated controls or treatments, and observed flakiness. One repetition cannot establish stability.

Artifacts may contain prompts, responses, generated code, and tool output.

## Write an eval

Use one ordinary `describeEval(...)` suite and one explicit `run(...)` call per case:

```ts
import { describeEval, StructuredOutputJudge } from "vitest-evals";
import { createPiDocumentationEvalHarness } from "../src/harness.ts";

const harness = createPiDocumentationEvalHarness();
const judge = StructuredOutputJudge({ expected: { ok: true }, match: "strict", allowExtras: false });

describeEval("Target workflow", { harness, judges: [judge], judgeThreshold: null }, (it) => {
  it("completes the task", async ({ run }) => {
    await run("Complete the target task.");
  });
});
```

The outer runner owns variants, repetitions, isolation, identity, persistence, and reporting. Eval files should contain only scenario setup, the model task, and deterministic grading.

Use `judgeThreshold: null` for comparative scoring. A low score is data, not an infrastructure failure. Reserve Vitest assertions for broken suite invariants.

## Task Agent evaluation

The Task Agent has an explicit source-checkout runner, separate from documentation comparisons and ordinary offline tests. Run from the repository root with `DEEPSEEK_API_KEY` already set:

```powershell
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/task-agent/cli.ts --suite all --concurrency 2 --output packages/evals/.eval/task-agent/my-run
node --import ./packages/coding-agent/src/experimental/source-resolver.ts packages/evals/src/task-agent/report.ts packages/evals/.eval/task-agent/my-run
```

This makes real, billable DeepSeek calls. The default model is `deepseek-flash`, with thinking off. The worker stores the key only in memory and removes it from its environment before exposing tools. Each case has an isolated workspace, profile, memory directory, process, and durable Session. Public validation commands are approved through the existing UI callback; shell commands and external reads are denied. Plans are approved through the normal plan-selection callback, never by directly changing controller approval state.

The fixed protocol contains 80 planned runs:

- Coding: 30 Medium and 10 Hard problems selected before observing outcomes from the official Hot100 plan. Metadata, fetch time, selection and source URLs are frozen in `fixtures/task-agent/hot100.json`.
- Tool choice: ten scenarios for read/explain, file discovery, symbol search, existing-file edits, file creation, reproducing a failing check before fixing, refusing external reads, Skill reference reads, MCP Resources, and MCP tools. Appropriate alternative read/search paths are allowed.
- Recovery: ten runs each for Agent SIGKILL/reopen, a real stdio MCP server exiting during a request/reconnecting, and interruption of a real DeepSeek response through a loopback fault proxy. Recovery cases use the first ten frozen Medium problems. State identity, approved revision, completion and duplicate file effects are checked separately. A planned fault that never occurs is not a success.

Coding tasks now use C++17 in `solution.cpp`, preserving the official `Solution` methods or design-class interface. Full Chinese problem statements and frozen official C++ templates are provided by default. The judge supplies platform node definitions and `main`, converts local test data into native arguments, and checks results, including input mutation for `void` methods. The compiler checks exact member-function types for `Solution` methods. Two local cases are visible; independent acceptance cases stay outside the model workspace. Compilation has a 60-second limit and the executable has a ten-second limit. This remains a finite local test suite, not an official LeetCode verdict or a proof of all complexity and pointer-identity requirements. Directed tool fixtures retain their existing small TypeScript programs; they are separate from the LeetCode tasks.

A GCC-compatible compiler must be on `PATH` (default `g++`), or set `CXX` to its executable path. `protocol.json` records the C++17 standard, compiler version and official C++ template fixture digest. Missing compilers fail before paid model requests. The public validation command remains Node running `public-tests.mjs`; that driver invokes the compiler and executable without adding harness code to the submitted `solution.cpp`.

The Agent keeps its actual intent classifier, plan/evidence checks, tools and recovery mechanisms. Each worker has a five-minute limit and 100 attempted tool calls, with at most three fixed continuation prompts. Automatic retry and compaction are disabled for these bounded scenarios; request interruption can therefore be observed. A source digest and runtime version are recorded in `protocol.json`. Pilots are separate from the formal cohort. Failures are not rerun to improve the score, and missing/timed-out runs remain in the planned denominator.

Each run preserves `result.json`, Session JSONL, approval decisions and usage, plus fault/checkpoint evidence where applicable. The report distinguishes code correctness, full workflow completion, directed tool-case success, and recovery state preservation. Usage includes intent-classification calls; cost is the Pi catalog estimate for returned usage, not a billing receipt. Interrupted requests may have unreported charges. These local child processes are not an adversarial-code security sandbox.

Use `--suite coding`, `--suite tools`, or `--suite recovery` for one axis. `--limit` and `--fault-count` select bounded pilots; `--fault-kind` and `--tool-scenario` target one fixture. `--dry-run` writes the planned protocol without model calls. `--resume` skips existing results, including failures; callers must supply the original model and cohort options. Use a new output directory for a new experiment.

Offline runner checks, from `packages/evals`:

```powershell
node ../../node_modules/vitest/dist/cli.js --config vitest.test.config.ts --run test/task-agent.test.ts
```

These tests mock provider traffic; the MCP restart test uses actual local fixture processes.

Use `--suite coding` and a new output directory for C++ coding evaluation without recovery. `--full-statements` is accepted but no longer required: complete frozen statements are always provided. `fixtures/task-agent/full-statements.json` retains the original official HTML and historical template data; current workspaces use C++ templates from `fixtures/task-agent/cpp-templates.json`, with separate source URLs, fetch time and per-template hashes. Historical TypeScript results remain unchanged and must not be reported as C++ results.

## SWE-bench Verified dataset

The complete official 500-instance test split is frozen separately in [`fixtures/swebench-verified/`](fixtures/swebench-verified/README.md), with pinned upstream revision, original Parquet, SHA256 manifest, inference-only inputs and evaluator reference records. Its loader lives in `src/swebench/`, independent of LeetCode's `src/task-agent/`.

Validate the dataset offline from the repository root:

```powershell
node packages/evals/src/swebench/cli.ts
```

This command validates data only. The separate `src/swebench/pilot.ts` runner executes the fixed five-instance real-model pilot, reusing the Task Agent runtime with container-only verification. `scripts/grade-swebench-pilot.py` invokes official Harness 5.0.2; `src/swebench/report.ts` joins observations and official verdicts. See the fixture README for commands and Windows LF transport adaptation. Results belong under `.eval/swebench-verified/`, with independent cohorts and reports.
