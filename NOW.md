# NOW
updated: 2026-11-27   by: orchestrator
assignment: DCK-004 (docs/assignments/DCK-004.md)
branch: feat/dck-004-failure-states   base: main after DCK-003 merge
state: in-progress

## Done this assignment

- Seeded the repository with guardrail workflows, agent templates, the read-only v0.1 contract copy and the DCK briefs.

## Next (in order)

1. DCK-004 failure and approval states. Also: enrich public/demo/scenario.json to the plan topology (controller plus 3 machines, about 6-8 distinctly named agents, several tasks with dependencies, handoff MessageSent events, stall while the heartbeat stays healthy, disconnect and requeue, usage exhausted, one approval pending mid-run then resolved). Make Communications show a readable chronological feed, including lifecycle events or enough message events that it is never empty mid-run. Move the freshness thresholds to the injected config. Type the communications filter target.

## Open questions / decisions (recommended default in brackets)

- Public Pages publication [park; ship a locally run, labeled replay until a decision is recorded].

## Decisions

- 2026-11-27: DCK-004 scope expansion approved: public/demo/** for the scenario enrichment, and src/app/app.* for injecting view config. The brief body anticipated scenario edits but omitted the path. Reversible.

- 2026-11-27: DCK-003 accepted by independent review (no P1 or P2; 131 tests). The orchestrator's browser check PASSED for replay, KPIs, topology and task/lease history, but found two demo gaps: Communications is empty at the end of the replay, and the scenario is thin (2 machines, 1 task, both agents named 'worker'). Both are added to DCK-004 scope, with the review P3s (literal freshness thresholds, untyped $any). Kept the honest 'fence unavailable' display until the contract carries the token. Merged. Reversible.

- 2026-11-27: DCK-002 accepted by independent review (no P1 or P2; 127 tests, 27 scenario events validate). Merged. Two code P3s moved to DCK-003, within its src/app/features/** paths. Pre-approved scope for DCK-003: src/app/features/replay/** for those P3s.

- 2026-11-27: DCK-002 header wiring (replay state and scenario label in the root shell) moved to DCK-003, which owns src/app/app.*. Rejected expanding DCK-002 scope because DCK-003 edits those files next anyway. Reversible.

- 2026-11-27: DCK-001 deep review Rework, spec-only. P2-1: add stale-leaseId specs for TaskStarted and TaskLeaseExpired, plus a live-supersession renewal spec whose expiry is later than the stored one, so fencing (not never-shorten) is what rejects it. P2-2: pin final KPI values and check per-entity machine and agent status, not selector recomputation. Also take P3s: pin the invalid reason, type-check optional exhausted as boolean (Relay additive field), and accept explicit null for optional fields. Deferred the P3 old-stream straggler and overlapping-usage cursor items to DCK-006, when recorded data arrives. Reversible.
- 2026-11-27: DCK-001 rework accepted by orchestrator diff inspection: fencing specs for stale leaseId and live supersession, with renewal later than both stored expiries; pinned KPIs; five mutations detected; 116 tests. Validator types optional exhausted as boolean ahead of the Deck contract-copy refresh. Merged.

- Worker sandbox denies .git writes and pwsh; orchestrator branches, runs mirror checks and commits worker changes after verification. Reversible.

- Start Deck now against the frozen v0.1 contract and fixtures rather than waiting for the Relay recovery demo. See docs/adr/0001. Reversible.
- Contract copied read-only from SwarmRelay b9a270fd62acc682b413919d4d49686914c5e517. Changes originate in Relay.

## Verification

- DCK-000 at 26503fa: npm ci, npm test 1/1, ng build, sync-skills -Check, guardrail check and git diff --check PASS (orchestrator-run). Independent review: Accept with three P3 findings, deferred: the brittle shell-text spec regex, the hard Node 26 engines range and the stale handoff Head line. Fold them into DCK-001 or DCK-005.
