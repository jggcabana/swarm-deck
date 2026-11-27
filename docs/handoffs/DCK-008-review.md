# DCK-008 review

- Base: eec912efa675a271af9370e455d55a788b16219a
- Head reviewed: d566beafcf9828878bc20b1cc90998a177ac177d (contract checkpoint 6d9a7c7)
- swarm-deck main tip: d92bcd3809332663be074a37bde5aa1e5d2f993e
- git merge-tree --write-tree d92bcd3 HEAD: clean, tree fe73a2332311a9a43839391fbb0c74e3b55e2921, no conflicts.

## Scope
Brief (out_of_scope, expected_diff 450) read before the diff. check-scope.ps1 -Base eec912e: PASS (13 paths). All 13 changed paths are under write_paths (docs/contracts/**, src/app/core/events/**, src/app/core/projections/**, docs/handoffs/DCK-008.md). No renames or deletes. No features/shared/app.*/public/README/angular.json touched. No pre-existing spec file modified (only 2 new specs added).
Diff size: 2775 insertions total, of which about 2450 are verbatim fixtures/contract and 72 handoff. Hand-written source+spec is about 330 lines, under 450. No overrun.

## Contract copy
SHA1 of every file matches `git show c2ea7a2:docs/contracts/<file>` in swarm-relay (event-v0.1.md, task-lease-v0.1.md, valid.json, invalid.json, fleet.json, .gitkeep). File sets identical. PASS.

## Verification (re-run)
- npm test -- --watch=false: PASS, 8 files, 220/220.
- npx ng build: PASS (175.58 kB initial).
- check-scope: PASS.
- git diff --check: PASS (no output).
- sync-skills -Check: NOT-RUN (orchestrator-run, not in this review's list).

## Checklist
- Fixture iteration: validate-event.spec (existing) iterates valid/invalid; new fleet-validation.spec.ts iterates fleet.json event cases; HTTP cases skipped, counted per kind and logged (53). PASS, but see P3-1.
- Fleet surface: controller role/leaseCapacity, plural renewals (fenced by lease/attempt/owner/nonshortening), load, progress subagentId, boardRef, AgentMessageSent, MessageAcknowledged all reduced (reducer.ts) and each covered in fleet.spec.ts with fixture events. PASS.
- idle-with-work labeled 'idle-with-work (heuristic)' (selectors.ts agentFleet); unknown load never flags. PASS.
- Commander sends with reserved ids: validator requires machineId/agentId 'commander' for senderId commander; reducer does not create phantom machine; spec asserts. Acks to commander accepted. PASS.
- Existing specs unchanged, legacy replay KPIs unchanged (replay-source spec passes untouched). PASS.
- Trace both ways: every acceptance bullet has specs; no new behaviour lacking a bullet.

## Findings
- P3-1 fleet-validation.spec.ts:18: the 53 skipped count and per-kind counts are hardcoded literals in the log string/assertion rather than derived from the data. Harmless (assertion pins counts) but the log line can drift.
- P3-2 docs/handoffs/DCK-008.md: stale "STATUS: PARTIAL" and claims that tests/build could not be rerun; they now pass on the committed head. Orchestrator should update status on merge.
- P3-3 reducer.ts MessageAcknowledged: acknowledgements are not cleaned or bounded; an unbounded array with an O(n) duplicate scan per ack. Acceptable for replay scale.
- No P1/P2 findings.

## Verdict
accept. Scope clean, contract byte-identical, all gates green on re-run, merge-tree clean against d92bcd3.
