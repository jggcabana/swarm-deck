# DCK-009 review

- Base: d4a67d1ac307c86722ef9433767d910a18554fab (main tip)
- Head reviewed: a88952b8e89816d91c7e3d7ef87d87d8ddc61f35 (feat/dck-009-design-system)
- git merge-tree --write-tree main HEAD: clean, tree 274b4aff584696fe315af6a2c83788bdb69fee49.

## Scope
Brief (out_of_scope, expected_diff 900) read first. check-scope.ps1 -Base main: PASS (21 paths). All 21 changed paths are adds except .gitignore, NOW.md (modified); no renames or deletes. No src/**, public/** or docs/contracts changes. Nothing was built from out_of_scope (no hooks, no Live Mode, no project skill install; .impeccable/config.json sets hook.enabled false, telemetry false). Diff +974/-3 vs expected 900: under 1.5x.
Changed lines match the handoff's list; the handoff's "+973" is off by one (immaterial).

## Verification (re-run)
- git diff --check main...HEAD: FAIL (exit 2). `.gitignore:51: new blank line at EOF` (the added block ends with a blank CRLF line). The handoff reports PASS. See P2-1.
- pwsh ./scripts/sync-skills.ps1 -Check: PASS ("Skill copies match.").
- check-scope.ps1 -Brief DCK-009 -Base main: PASS (21 paths).
- check-scope with -Paths README.md for DCK-010..017: all eight manifests parse (010-016 report "OUT P README.md", a correct verdict not a manifest error; 017 PASS because README.md is in its write_paths).
- npm test / ng build: NOT-RUN (docs-only; no src change).

## Acceptance vs evidence
- PRODUCT.md schema 1: present, inferred facts labelled. PASS.
- Baseline critique in handoff: present with scores, cognitive load, priority issues. PASS (the dual-agent method cannot be reproduced from the repo; accepted as reported).
- DESIGN.md: NOT delivered. Acceptance bullet 3 names DESIGN.md. Deviation is declared in the handoff (Decisions and trace), NOW.md ("Plan corrections") and ADR 0002 (Decision 1, Process deviations), and DCK-012 now owns it (write_paths, acceptance, read_paths of 013-017 reference it). The reasoning (Impeccable writes DESIGN.md from the built world; a world specification stays in the shell surface brief meanwhile) is coherent and recorded in three places. Judged justified and recorded. However DCK-009.md's own acceptance text was not amended to match (see P3-1).
- Surface briefs: six files (shell+overview, fleet, tasks, inbox, usage, events) cover the seven surfaces named. PASS.
- ADR 0002: present; consistent with NOW.md decisions (same seed, same deviations, same rejected options, same reversibility). PASS.
- Briefs DCK-010..017: present, standard frontmatter, write_paths, out_of_scope, expected_diff, acceptance naming the Impeccable detect leg. The ADR sets the audit/critique gates ("no P0/P1, >=16/20") but individual briefs only list the `impeccable detect` leg in verification, while the brief acceptance requirement was "names the Impeccable review gates". See P2-2.

## Facts check
- Scenario counts: fleet 148 (REL-018 @ ddc9d69), recovery 97 (REL-009 @ 326b354), synthetic 105: verified from public/demo JSON. PASS.
- "Relay has no approval endpoint": grepped swarm-relay src/Relay.Server; map endpoints are leases, workers (register/control/heartbeat), messages (post, inbox, ack). No approval endpoint. PASS. "Operator writes for pause/drain/resume, commander messages, acks": consistent with WorkerEndpoints /control and MessageEndpoints. PASS.
- Fence omitted from v0.1 stream: consistent with view-selectors.ts fence: null.
- Contract-like content in source: the surface brief states "The direction contract never enters source or the DOM"; no src touched. PASS.
- No fabricated metrics found in PRODUCT.md; its "no testimonials/metrics" line is accurate.

## Downstream briefs vs the code
- Selectors exist: agentFleet (with idleWithWork), messageReceipts, fleetUsage, fleetKpis (selectors.ts:24,58,72,83). state.rejectedResults exists (state.ts:48). PASS.
- Seek feasibility (DCK-011): ReplaySource.stepReplay is a pure exported step and observers already have reset(snapshot) (replay-source.ts:13,76-83); seek(n) as fold of stepReplay over 0..n is straightforward and the "seek(n) == n steps" spec is natural. No core edits needed. Note stepReplay builds timeline, so fold must use it, not reduceEvent alone; the brief's "reducing events 0..cursor" wording could mislead (P3-3).
- Angular router is a dependency already (package.json). Budget 4kB/8kB component styles consistent with DCK-010 text.
- write_paths sufficiency: no brief needs core or contracts. DCK-010 spec reading styles.css can use the ambient node:fs declaration already present. DCK-011 can use src/app/app.* for app.config.ts. Sequencing 009->010->...->017 linear and sane; DCK-012 produces DESIGN.md consumed by 013-017.
- DCK-017 write_paths is `src/**`, which includes src/app/core, while its out_of_scope forbids core edits; check-scope will not catch that (P3-2).
- Contradiction: DCK-010 acceptance forbids "unavailable" as a null variant; DCK-014 mandates the literal line "Fence: unavailable in the v0.1 stream" (P3-4).
- expected_diff looks low: DCK-010 (tokens, 7 components with specs, formatters, contrast spec) at 350; DCK-011 (router, shell, slider, incident selector, seek with exhaustive spec, shortcuts) at 400; DCK-012 (selectors, overview, DESIGN.md) at 300; DCK-015 (two views, 5,000-row spec) at 350. Likely 1.5x+ overruns (P2-3).

## Findings
- P2-1 .gitignore:50-51 (added block ends with a blank CRLF line): `git diff --check` fails; handoff docs/handoffs/DCK-009.md Verification table says PASS, which is false. Fix: remove the trailing blank line (and use LF), re-run, and correct the handoff row.
- P2-2 docs/assignments/DCK-010..017.md `verification:`: only `impeccable detect` is listed; the audit/critique gates (no P0/P1, audit >=16/20, every heuristic >=3) exist only in ADR 0002 Consequences. Acceptance required briefs to name the review gates. Fix: add one acceptance or verification line per brief (or a line in the shared footer) referencing the audit and critique thresholds.
- P2-3 docs/assignments/DCK-010,011,012,015 `expected_diff`: unrealistically low for the acceptance (DCK-011 likely 800+). An unreported 1.5x overrun would be flagged later. Fix: re-estimate (suggest 010: 700, 011: 800, 012: 600, 015: 700, 013/014: 500) or note the split plan.
- P3-1 docs/assignments/DCK-009.md acceptance bullet 3: still requires DESIGN.md; the deviation is only in handoff/ADR/NOW. Amend the brief (allowed: it is in write_paths) so the record agrees.
- P3-2 docs/assignments/DCK-017.md write_paths `src/**`: broader than needed; narrow to exclude src/app/core (e.g. list src/app/features/**, src/app/shared/**, src/app/app.*, src/styles.css, src/index.html).
- P3-3 docs/assignments/DCK-011.md acceptance 4: say seek folds `stepReplay` (not bare reducer) so timeline equals stepping.
- P3-4 DCK-014 vs DCK-010: reconcile "unavailable" wording (allow the fence line as an explicit exception).
- P3-5 DCK-011/013/014: `?at=`, `?node=`, `?task=` are hash-route query params while `?scenario=` currently lives in location.search (app.ts reads it once at construction); state which query each belongs to.

## Verdict
Accept with fixes before merge: no P1. Rework is small and mechanical: P2-1 (false PASS claim, trivial whitespace), P2-2 and P2-3 in the briefs. Scope is clean, DESIGN.md deferral is justified and recorded, facts check out against the repo and Relay. Recommend the orchestrator apply P2-1..3 and optionally P3s, then merge without a second full review.
