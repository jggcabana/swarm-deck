# DCK-002 review

Reviewer: independent (did not author). Verdict: **ACCEPT**

## Refs
- Base (main at review): 7e1df3acb50f3e0f21ea7f031025aa30ac452c55
- Head: 0e9bab5469cd75b1c28286233d280f08036647c3 (feat/dck-002-replay-engine), one commit `wip(DCK-002): ...`
- `git merge-tree --write-tree main HEAD`: exit 0, clean, tree 0966839e3058d7e5be6f49cc2d2775dbd9e5202e. PASS.

## Changed paths vs write_paths (git diff --name-status main...HEAD)
- A docs/handoffs/DCK-002.md: in scope
- A public/demo/scenario.json: in scope
- A src/app/core/transports/event-transport.ts: in scope
- A src/app/features/replay/{replay-controls,replay-source,replay-source.spec,scenario}.ts: in scope
- M NOW.md: OUTSIDE the brief's write_paths (no renames or deletes). It is the orchestrator's recorded decision (header wiring moved to DCK-003) and was authorized in the review request, so it is not a failure. See P3-1.
- No docs/contracts or app shell files touched. Changed lines match the handoff's file list (920 insertions, 1 deletion, all in NOW.md).

## Verification re-run (PATH reloaded)
- `npm test -- --watch=false`: PASS, 4 files, 127 tests (11 new).
- `npx ng build`: PASS, initial 94.42 kB.
- `pwsh ./scripts/sync-skills.ps1 -Check`: PASS, "Skill copies match."
- `git diff --check main...HEAD`: PASS, exit 0.
- `git diff --name-only main...HEAD`: PASS, 8 paths, above.
- `git merge-tree --write-tree main HEAD`: PASS, clean.
- `gitleaks git --redact --no-banner --ignore-gitleaks-allow --log-opts=--all .`: PASS, 7 commits, no leaks.

## Check results
- Transport interface (event-transport.ts:5-22): snapshot() returns streamId, exclusive watermark and projection state. subscribe(afterSequence, observer) gives synchronous ordered catch-up then live delivery, with a reset hook. connection signal is 'connected'|'closed'. PASS.
- Deterministic clock: logic uses only the injected ReplayClock (replay-source.ts). The sole setTimeout/clearTimeout/performance.now is in the `browserClock` default wrapper (event-transport.ts:27-31). No Date.now. `Date.parse` at replay-source.ts:97 only parses scenario timestamps, which is deterministic. Specs use a FakeClock. PASS.
- Controls: play, pause, step, reset and 1x/2x/5x, with idempotence, fractional-delay preservation and closed/ended handling, covered by specs (spec lines ~120-170) and by rendered buttons. Reset spec records the event sequences, resets, replays, then asserts equal order and `toEqual` on the final snapshot. It also asserts the empty reset snapshot (watermark 0, tasks empty), so it is not vacuous. PASS.
- Scenario: metadata `{label: "Synthetic two-worker recovery", synthetic: true}`. 27 events, one contiguous stream. All are validated through parseScenario/validateEvent, and the spec asserts accept for each, with no diagnostics or gap at any step. Story beats present: register (seq 1-6), lease/assign/start (8-9), progress (10), stall (12, AgentStatusChanged stalled), disconnect (13-14), lease expiry and requeue (15-16), second lease (18-19), usage exhausted (21-22), approval requested and resolved (23-25), completion (27). Missing beats: none. PASS.
- Synthetic content: only "Synthetic alpha/beta", "worker", "demo-*" ids. No employer or real names. PASS.
- Header acceptance (root wiring): deferred to DCK-003 per NOW.md decision. ReplayControls component is built and tested. Not failed.

## Findings
- P3-1: NOW.md is outside write_paths (NOW.md:13,21). Authorized orchestrator edit; no action beyond recording it.
- P3-2: docs/handoffs/DCK-002.md:3-8 is stale. It says STATUS: PARTIAL and "Head ... implementation is uncommitted", but head 0e9bab5 is committed. The root-header item is open there but moved to DCK-003 in NOW.md. Update at merge or handoff close.
- P3-3: replay-source.ts:28 `projection` computed does a full structuredClone of the Maps on every change. Fine at 27 events; revisit if DCK-003 views read it in hot paths or with large recorded runs (DCK-006).
- P3-4: replay-source.ts:97 `nextDelay` uses Date.parse differences. Any timestamp the validator accepts but Date.parse cannot parse gives NaN. The validator's UTC form is presumably safe, but a spec that pins a fractional-second timestamp would harden it.
- P3-5: The production bundle does not reach ReplayControls or ReplaySource until DCK-003 wires them (the build only proves compilation).

No P1 or P2 findings.

## Verdict: ACCEPT
All acceptance items except root-header wiring are met and independently verified. That item was moved to DCK-003 by recorded decision. The scenario covers the full story, the engine is clock-injected and deterministic, and every verification leg is green.
