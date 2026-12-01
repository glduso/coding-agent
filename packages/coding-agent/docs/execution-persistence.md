# Execution persistence

This layer adapts DeepSeek Harness's execution boundaries and interrupted-turn repair to Pi's existing session tree. It keeps Pi's agent loop, message format, compaction, and session projection.

Reference revision: `deepseek-ai/deepseek-harness@841f76d3c51966375ebed9b25512ebce4ac02079`.

- [Event vocabulary](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/types.ts)
- [Pending-tool and interrupted-turn repair](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/session/src/repair.ts)

The implementation adapts the algorithm and semantics; it does not import Harness or its plugin runtime.

For the source-level comparison, retained Pi differences, verified limits, and follow-up acceptance criteria, see [Session / Event Log / Recovery 对照核查](harness-recovery-comparison.md). “Harness-style” here describes the implemented boundaries and repair policy; it does not claim full protocol, storage-backend, or runtime-rehydration parity.

## Records and lifecycle

State-only records use Pi custom entries with `customType: "harness.execution.v1"`. Pi's `id` and `parentId` provide ordering and branch provenance; there is no second message log or separate Harness sequence counter.

| Pi lifecycle | Execution event |
| --- | --- |
| `agent_start` | `turn/start` |
| `turn_start` | `step/start` |
| Approved model-issued tool, immediately before execution | `tool/call` with its call ID |
| `turn_end` after persisted tool results | `step/end` |
| `agent_end` | `turn/end` with completed, aborted, or error reason |

A Harness step means one model response and its requested tools. It is not a plan item. A recorded turn is a low-level Pi run: automatic retries and queued continuations can create more runs before `agent_settled`. No application task completion is inferred from `agent_end`.

Assistant requests and tool results remain native Pi messages, stored once. The tool-start event references the native request instead of copying its arguments. Custom lifecycle records do not enter model context.

## Durability

`SessionManager.appendEntriesBatch()` serializes and accepts messages and custom entries in order. Serialization or acceptance failure rolls back that batch's in-memory branch position. Accepted batches drain together after about 200ms or at an explicit durability barrier. A batch is not a crash-atomic transaction: complete records may survive as a prefix.

`SessionManager.flush()` materializes even a state-only session and syncs accepted writes. An ordinary drain failure rolls back and syncs the old length, retains the batch, pauses the timer, and blocks further acceptance until explicit retry. Failed rollback or uncertain close/publication fences the writer until reopening. Durability checkpoints run before model requests, before model-issued tools, at low-level run completion, and before settlement. Checkpoint errors block further work or surface as Pi run errors. No external API call or tool effect can be made atomic with a local JSONL append.

History reads, including `SessionManager.open()` and `loadEntriesFromFile()`, never repair the source. Under an exclusive writer, a partial final JSON/UTF-8 fragment is removed before appending; complete final records are retained and terminated. History inspection remains tolerant, while execution ownership rejects interior corruption, invalid record structure, duplicate identities, unsupported versions, and broken/cyclic parents. Execution and task replay also validate their own transitions.

Writers use a kernel-owned lease, not a timeout lock. A reader cannot upgrade a stale snapshot after another writer changed the file. New files and migrations publish a synced staging file; append drains use write/sync/rollback. `close()` drains a writer and releases ownership even on failure. See [the persistence foundation](persistence-foundation.md) for platform details, lifecycle requirements, source/license attribution, and failure semantics.

## Recovery

Before a resumed `AgentSession` is exposed, and before running from a selected tree prefix:

1. Acquire write ownership, validate the loaded snapshot, repair a physical tail if necessary, and replay the active branch, including lifecycle events omitted from model context by compaction.
2. Pair assistant requests with native tool results.
3. Supply error results for unanswered requests: `TOOL_NOT_STARTED` if no start marker was recorded, otherwise `TOOL_OUTCOME_UNKNOWN`.
4. Append an open `step/end`, then `turn/end` with reason `interrupted` or `forked` according to the inherited cut.
5. Flush before using the repaired context.

Recovery preserves recorded history, never runs tools, and is idempotent even if a previous recovery appended only part of its closing batch. An unknown outcome does not imply the operation failed: callers must inspect files or external state before retrying a side effect.

## Branch selection and fork effects

`branch()` and `resetLeaf()` append a file-level `{ type: "leaf", version: 1, leafId, fromId, sessionId, sessionFile?, timestamp }` record and flush before returning. `branchWithSummary()` also flushes its summary. Reopening replays physical records in order: a selection moves the pointer, and a later tree entry advances it. Selection records are excluded from `getEntries()`, the tree, entry counts, and model context; existing history is not rewritten. Invalid versions or pointers are rejected. Files containing these records require a reader that supports this extension.

Selections use the existing lease, stale-snapshot check and journal. A failed durability barrier reports an error and retains the accepted selection for explicit retry; further appends remain blocked. A reader can still see the last durable selection. Retrying the same selection flushes pending state instead of silently reporting success.

New-session forks record the source session ID, source cut, and locally retained cut in the header's `fork` field; `parentSession` retains the source path. Same-file selections retain their source in the navigation record. Label reconstruction does not lose the inherited cut. Synthetic results store `details.recovery` with code, cause, and origin, independently of the source file remaining available. A new turn after that cut is an ordinary interruption, not a second inherited fork.

A forked `TOOL_NOT_STARTED` can still represent an operation executed later by the source branch. Unless a preceding permission decision classified it as read/control, recovery adds `TOOL_FORK_REVIEW_REQUIRED`. The task and tool gates, including standalone verification and memory writes, require inspection through `/task resolve-call <id>` before further effects. Automatic file reconciliation cannot waive this fork-specific review: a current matching hash does not exclude a later source-branch write. A matching name or a tool's read-only hint does not prove historical classification. Ordinary interrupted `TOOL_NOT_STARTED` remains distinct. UNKNOWN retains its existing review requirement.

Review is branch-local and durable, does not fabricate success evidence, and never executes or retries the old call. The original file need not be reopened or locked: its absence never proves the effect did not happen. After inspecting external state, the user must coordinate with any still-running source session before permitting a new effect; this is not an external-service transaction or a cross-branch execution lock.

## Scope

This layer implements journal consistency, cross-process writer exclusion, and conservative interrupted-result recovery. Nested outputs remain represented by Pi's parent-tool result and are not independently replayed. The [unified tool layer](tool-permissions.md), when its final policy is composed, additionally records each nested permission, dispatch and settlement so interrupted side effects block further dispatch until inspection. The [task runtime](task-runtime.md) adds versioned plan approval, file hash reconciliation, evidence-backed progress, and explicit continuation. Job reconnection and long-term memory remain outside these layers.

The tests use the local faux provider. No live DeepSeek requests or paid credentials are used. The crash test kills a child after a file side effect and before its result, then checks recovery without repeating the effect.

From `packages/coding-agent`, run:

```powershell
node ../../node_modules/vitest/dist/cli.js --run test/session-branch-recovery.test.ts test/session-persistence.test.ts test/task-replay.test.ts test/session-execution.test.ts test/suite/task-recovery.test.ts test/suite/agent-session-execution.test.ts test/session-manager
```

The source checkout needs its normal dependencies and generated model data. On Windows, set `TEMP` and `TMP` to a writable directory if the host's default temporary directory denies Vitest cache renames.
