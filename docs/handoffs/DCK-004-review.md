# DCK-004 review

- Base (main at branch point): ac32b7e723d5004fec53208e90fdf0f3b08859f3
- Head: 67cf980e28f1e8f0b85105b73ed4f943b1ca8ac5 (branch feat/dck-004-failure-states; commits f7a3099, 67cf980)
- Reviewed independently; no code edited.

## Verdict: ACCEPT

## Verification (re-run by reviewer)

| Leg | Result | Evidence |
| --- | --- | --- |
| npm test -- --watch=false | PASS | 6 files, 140 tests passed |
| npx ng build | PASS | initial 172.84 kB raw / 47.63 kB transfer |
| pwsh ./scripts/sync-skills.ps1 -Check | PASS | "Skill copies match." |
| git diff --check main...HEAD | PASS | exit 0, no output |
| git merge-tree --write-tree main HEAD | PASS | clean, tree ac0c5db1a4d15523badf0c6d42e018a531a6b120 |
| gitleaks (all history, --ignore-gitleaks-allow) | PASS | 12 commits, no leaks |
| git diff --name-only main...HEAD | PASS (see below) | 15 paths, no renames or deletes |
| Browser check | NOT-RUN | orchestrator's leg |

## Path check
Changed: NOW.md, docs/handoffs/DCK-004.md, public/demo/scenario.json, src/app/app.spec.ts, src/app/app.ts, src/app/features/{communications/communications.ts, failure-states.spec.ts, replay/replay-controls.ts, replay/replay-source.spec.ts, replay/replay-source.ts, tasks/tasks.ts, topology/topology.ts}, src/app/shared/ui/{replay-view-state.ts, view-config.ts, view-selectors.ts}.
All are in write_paths (features/**, shared/ui/**, handoff) or the approved additions (public/demo/**, src/app/app.*). NOW.md is the exception: see P3. No contracts, hooks, or scanner config touched. Claimed changes match the diff stat (15 files, +1955/-262).

## Acceptance check
- Stall with healthy heartbeat: failure-states and replay-source specs assert laptop online while qa is stalled (derived from threshold, not forced). Offline machine and worker, lease expiry (delivery-1 expired) and reassignment (delivery-2 current vs historical) are asserted in app.spec against the rendered #tasks.
- Usage band, unknown rendering and exhausted worker: topology.ts renders 'unknown' for null values (topology.ts:28-32); the replay spec asserts review is exhausted and gets no further leases; lead and rescue have no usage reports.
- Approval: contract-change pending 22s to 30s with reason, labeled simulated, resolved approved; final pending count is 0.
- Empty, gap and disconnected states have specs (failure-states.spec.ts).
- Scenario: metadata.synthetic true; 105 events validated by the DCK-001 validator in spec; 3 machines, 7 distinct agents, 6-task DAG, 9 messages. QA stall, VM disconnect, requeue, exhaustion and completion are present. No real or employer names found.
- Independence: app.spec.ts:27-43 and replay-source.spec.ts final KPIs use hand-counted literals. Intermediate checks (per-step feed length, stall status) read selectViews, but the pinned scenario values are literals.
- $any removed from src/app (grep empty). Thresholds injected via DECK_FRESHNESS in app.ts; a spec covers it.

## Findings
- P3: NOW.md was modified (+2 lines, a decision entry) and is outside the brief's write_paths. It appears to be the orchestrator's own decision record, not worker code. Acceptable. Ensure it is attributed to the orchestrator commit.
- P3: docs/handoffs/DCK-004.md still says the head hash is not supplied. Update it to 67cf980 at merge.
- P3: Several per-step specs derive stall/feed state through selectViews. The final pinned values are literal, so this is low risk.
