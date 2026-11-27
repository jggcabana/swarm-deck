# NOW
updated: 2026-11-27   by: orchestrator
assignment: DCK-001 (docs/assignments/DCK-001.md)
branch: feat/dck-001-event-reducer   base: main after DCK-000 merge   last green: 26503fa
state: in-progress

## Done this assignment

- Seeded the repository with guardrail workflows, agent templates, the read-only v0.1 contract copy and the DCK briefs.

## Next (in order)

1. DCK-001 typed event model and reducer over the contract fixtures.
3. DCK-002 replay engine. DCK-003 views. DCK-004 failure states. DCK-005 labeled static build. DCK-006 recorded Relay run.

## Open questions / decisions (recommended default in brackets)

- Public Pages publication [park; ship a locally run, labeled replay until a decision is recorded].

## Decisions

- Worker sandbox denies .git writes and pwsh; orchestrator branches, runs mirror checks and commits worker changes after verification. Reversible.

- Start Deck now against the frozen v0.1 contract and fixtures rather than waiting for the Relay recovery demo. See docs/adr/0001. Reversible.
- Contract copied read-only from SwarmRelay b9a270fd62acc682b413919d4d49686914c5e517. Changes originate in Relay.

## Verification

- DCK-000 at 26503fa: npm ci, npm test 1/1, ng build, sync-skills -Check, guardrail check and git diff --check PASS (orchestrator-run). Independent review: Accept with three P3 findings, deferred: the brittle shell-text spec regex, the hard Node 26 engines range and the stale handoff Head line. Fold them into DCK-001 or DCK-005.
