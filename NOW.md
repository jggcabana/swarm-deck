# NOW
updated: 2026-11-27   by: orchestrator
assignment: DCK-000 (docs/assignments/DCK-000.md)
branch: main   base: (seed commit)   last green: (pending)
state: in-progress

## Done this assignment

- Seeded the repository with guardrail workflows, agent templates, the read-only v0.1 contract copy and the DCK briefs.

## Next (in order)

1. DCK-000 scaffold the Angular workspace, CI and README skeleton.
2. DCK-001 typed event model and reducer over the contract fixtures.
3. DCK-002 replay engine. DCK-003 views. DCK-004 failure states. DCK-005 labeled static build. DCK-006 recorded Relay run.

## Open questions / decisions (recommended default in brackets)

- Public Pages publication [park; ship a locally run, labeled replay until a decision is recorded].

## Decisions

- Start Deck now against the frozen v0.1 contract and fixtures rather than waiting for the Relay recovery demo. See docs/adr/0001. Reversible.
- Contract copied read-only from SwarmRelay b9a270fd62acc682b413919d4d49686914c5e517. Changes originate in Relay.

## Verification

- NOT-RUN: awaiting DCK-000.
