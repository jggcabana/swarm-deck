# DCK-001 independent review

- Assignment: DCK-001 Typed event model and reducer (effort high, risk: contract)
- Branch: `feat/dck-001-event-reducer`
- Base: `main` = `ef3f848fb4d08e1c90ab488923ee6997b36006a8`
- Head: `41f9853`
- Reviewer: independent reviewer agent (not the author or committer)

## Verdict: Rework

The implementation looks correct. Every fixture is classified correctly, the reducer is pure, ordering, dedup and gap handling meet the brief, and every verification leg is green. Rework is still needed because two properties the handoff claims are not proven by the specs. Lease-token fencing is untested on `TaskStarted` and `TaskLeaseExpired`, and the superseded-renewal assertion is vacuous (P2-1). The "derived counts agree with per-entity status" acceptance check is tautological for tasks and only checks totals for machines and agents (P2-2). Both fixes are spec-only and small.

## Findings

### P1

None.

### P2

**P2-1. The specs do not prove stale fencing-token rejection.**
- `src/app/core/projections/reducer.ts:176` (`TaskStarted`) and `reducer.ts:194` (`TaskLeaseExpired`) gate on `leaseId` matching the live attempt. No spec sends a mismatched `leaseId` to either event: the spec uses `leaseId` only at `reducer.spec.ts:108`, `:121`, `:123` and `:124`. If either check were deleted, the suite would still pass. A reviewer probe against the compiled module confirmed the current code does reject the stale lease (task stays `leased`), so this is a test gap, not a behavior defect.
- The assertion at `reducer.spec.ts:115` is vacuous for supersession fencing. The `heartbeat-lease-renewal` fixture renews to `2026-11-28T09:00:22Z`, which is earlier than the stored `09:01:12Z`. The never-shorten rule at `reducer.ts:127` rejects it whatever the attempt's state. The attempt is also already `expired`, not live. Use a later `expiresAt` with the old attempt/lease after reassignment, and also assert that the new attempt's `expiresAt` is unchanged.
- Live supersession has no direct test: a `TaskAssigned` while another attempt is still `leased`/`running` triggers `retireTask('superseded')` at `reducer.ts:162`. After it, late `TaskCompleted` from the superseded attempt should be ignored and the old agent should be released. Today this is only covered indirectly through expiry and requeue.
- Required: add table cases for stale `leaseId` on `TaskStarted` and `TaskLeaseExpired`, for a later-dated renewal from a superseded attempt, and for completion from a live-superseded attempt. Each must assert that task, attempt and agent state are unchanged.

**P2-2. The KPI agreement assertions are partly tautological.**
- `reducer.spec.ts:35` counts tasks with `t.status`, which is exactly the selector's own expression (`selectors.ts:28-29`). It cannot detect a projection error, only a bug in the `count` helper.
- `reducer.spec.ts:33-34` checks only that machine and agent counts sum to the map sizes. It never compares `kpis.machines[s]` with per-entity `machineStatus(m, clock)` or `kpis.agents[s]` with `agentStatus(state, a, clock)`, which is where the clock-derived logic lives.
- `reducer.spec.ts:36` repeats the selector's predicate for pending approvals.
- Nothing pins the expected final KPI values after the end-to-end replay, beyond WEB-002 being `completed` (`:42`). A reducer that put every agent or machine in the wrong status would pass.
- Required: assert per-status agreement against `machineStatus` and `agentStatus` for every entity, and pin the expected final KPI object, including utilization, for the full fixture replay.

### P3

**P3-1. The validator spec checks the outcome kind but not the reason.** `validate-event.spec.ts:13` only asserts that `reason` is nonblank. A reviewer probe found that all 33 invalid fixtures are rejected for the field that matches their name; for example, `missing-lease-id` gives `Invalid TaskStarted payload field: leaseId`. Pinning the field per case (or at least a substring) would stop a regression where a case gets the right kind for the wrong reason. The specs do read the original fixture files (`validate-event.spec.ts:5-6`, `reducer.spec.ts:6`), not copies.

**P3-2. A straggler from the old stream wipes the new stream.** `reducer.ts:24` resets on any `streamId` change in either direction. If a late event from the previous stream arrives after a replacement, the projection discards the new stream and re-adopts the old one. A probe produced an empty state with `gap {expected 1, received 4}`. The event is not applied silently, so state is not corrupted, but the current state is lost. Consider recording retired stream IDs, or setting `snapshotRequired` instead of adopting the old stream. This can be deferred to DCK-002 transport.

**P3-3. An overlapping usage interval wedges the cursor.** `reducer.ts:44` diagnoses the overlap without advancing the cursor and without setting `snapshotRequired`. Every later event then shows up as a gap, and redelivery repeats the same diagnostic. Treating the event as malformed is defensible under the contract, but the replay engine needs an explicit recovery signal.

**P3-4. Interop risk: optional non-measurement fields set to `null` are rejected.** `validate-event.ts:42` (`renewal`) and `:49` (`headCommit`), and likewise `reason?`, use `optional()`, which accepts `undefined` but not `null`. That matches the contract text, and no current fixture sends `null`. However, if Relay's C# serializer emits nulls for absent optionals, valid heartbeats and completions will be dropped as `invalid-payload`. Confirm Relay's null-handling during the next contract refresh.

**P3-5. Contract refresh: Relay's new optional `HeartbeatReceived.payload.exhausted` (boolean).** The validator does not reject it. `shape`/`schemas` only check the listed fields (`validate-event.ts:30-31`, `:87-89`), so `exhausted: true` is accepted and ignored, as the contract requires for additive fields. It is also not type-checked: a probe showed `exhausted: "yes"` is accepted. When `docs/contracts` is refreshed, add `exhausted: optional(boolean)` to the schema, add it to `Payloads` in `event.ts`, and decide whether it should feed agent/worker state. This is not a defect of this brief.

## Checked and found acceptable

- Fixtures: all 30 valid cases give their expected kind (29 `accept`, 1 `skip-unknown-event`) and all 33 invalid cases give their expected kind, each with a field-specific reason. Each envelope classification has the right precedence (envelope, then version, then type, then payload).
- Purity: no `Date.now`, `Math.random`, `new Date()` or I/O anywhere under `src/app/core`. `Date.parse` is used only as a pure parse. Accepted events `structuredClone` both state and event. Early-return paths build new objects or return the same reference. `reducer.spec.ts:45-56` asserts that the input state and caller event are unchanged and that output is deterministic. That test is not vacuous.
- Task and agent state are separate maps with the brief's exact vocabularies (`state.ts:3-5`).
- Dedup and gaps: an exact `(eventId, sequence)` duplicate returns the same state object (`reducer.spec.ts:59`, `toBe`). A conflicting ID or sequence sets `snapshotRequired` without advancing the cursor. A gap leaves entities and the cursor unchanged and records `{expected, received}`, and catch-up is tested (`reducer.spec.ts:67-78`).
- Selectors: KPIs are derived only from projections. Utilization returns `value: null` and `label: 'N/A'` on a zero denominator (`reducer.spec.ts:184`). Unknown or missing usage propagates `null` and is kept distinct from measured `0` (`reducer.spec.ts:195-208`). Liveness and stall use an injected `ReplayClock` with thresholds, and both states are tested with injected `now` values (`reducer.spec.ts:188-194`).
- Scope: all 9 changed paths are within `write_paths`. `docs/contracts`, `NOW.md` and the guardrail files are untouched.
- Concurrent clients and `FakeTimeProvider` do not apply to a pure single-threaded TS reducer. The equivalents here are interleaved attempts (P2-1) and the injected replay clock (covered).

## Verification (re-run by the reviewer, with PATH reloaded from Machine+User)

| Leg | Exit | Result | Evidence |
| --- | --- | --- | --- |
| `npm test -- --watch=false` | 0 | PASS | 3 files, 100/100 tests |
| `npx ng build` | 0 | PASS | Initial total 94.42 kB |
| `pwsh ./scripts/sync-skills.ps1 -Check` | 0 | PASS | Skill copies match. |
| `git diff --check main...HEAD` | 0 | PASS | No whitespace errors |
| `git diff --name-only main...HEAD` | 0 | PASS | 9 paths, all within write_paths |
| `git merge-tree --write-tree main HEAD` | 0 | PASS | Clean tree `1880efb7021d43049818201b74d04b4474f8e0dd` |
| `gitleaks git --redact --no-banner --ignore-gitleaks-allow --log-opts=--all .` | 0 | PASS | 4 commits scanned, no leaks found |

Reviewer probes compiled the core modules into the session scratchpad only. No repository file other than this review was written, and nothing was committed.
