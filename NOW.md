# NOW
updated: 2026-11-29   by: orchestrator
assignment: none (DCK-022 shipped)
branch: main (pushed at 7c40db8; hosted CI, gitleaks and commit-identity green)
state: DCK-019 Impeccable gate fixes shipped. Critique 30/40 (baseline 19, pre-fix 26) with every heuristic at 3; audit 17/20 (pre-fix 13); detector 0 primary. Neither gate has a P0 or P1. Specs 426/426; build, smoke, mirror and diff check pass.

## Done this assignment

- Seeded the repository with guardrail workflows, agent templates, the read-only v0.1 contract copy and the DCK briefs.

## Next (in order)

0. Tonight (owner, 2026-11-29): dashboard polish before going public. Read C:/src/.orchestrator/handoff-2026-11-29-dashboard-polish.md. Live LAN execution is deferred.

0. Owner's last activity: the second-laptop LAN check (Relay docs/demo/live-lan.md). DCK-020 and DCK-021 have shipped.
0b. DCK-021 follow-ups:
   - P2: the live pill is a focusable div with no role (add role="status" or make it non-focusable).
   - P3: the dock hard-codes "127.0.0.1:5080 via dev proxy".
   - P3, Relay simulator: completed tasks show "75 of 100" progress.
   - The contract-copy refresh for REL-025.
1. Relay follow-up (upstream): commander MessageAcknowledged events carry machineId/agentId `commander`, but the contract says commander acks omit both. Align the producer or amend the contract; Deck accepts both forms meanwhile.
2. DCK-019 follow-ups (P3):
   - D1: on phones the incident caption stays in the sticky masthead (184 of 844 px).
   - D4: the lease-stall onset reads #14 and then #15 at the replay frontier.
   - The reducer copies the whole state (structuredClone) on every event; make it copy-on-write, and benchmark a 5,000-event replay.
   - A hashchange that switches scenario is ignored.
   - Task IDs appear as both PAN-101 and pan-101.
   - On Overview, the replay button and the Show-in-Events link show the same visible text, "#N".
   - Usage point targets overlap at 390 px, accepted under the WCAG 2.5.8 equivalent-control exception.
3. Pages publication (parked; see below), then the roadmap's Sunday polish (READMEs, fresh-clone smoke).

Open questions / decisions (recommended default in brackets)

- Public Pages publication: decided 2026-11-29, published (see Decisions).

## Decisions
- 2026-12-06 (owner: Deck work runs natively): Deck no longer uses sol workers. Opus plans, decides and merges; Sonnet implementer and reviewer subagents do the work in worktrees. **DCK-031 merged (68e9ff1) and pushed.** The Fleet page gains a SwarmViz `<svz-fleet>` stage above the table.
  - Envelopes go through `createRelayAdapter().ingest()` into `push()`. Catch-up and replacement fold through `fleetModel.reduce` into `data` (no motion).
  - Replay passes the replay clock as `options.now`. The stage hides in background tabs and is disposed on route leave.
  - `svz-select` selects the table node. Live mode reads only the live source.
  - Review REWORK on one P1: relative `file:../swarm-viz` deps break `npm ci` in CI and the Pages build. Decision: vendor `npm pack` tarballs in `vendor/swarmviz/`, pinned to swarm-viz 4384615, until npm publish. Rejected: a cross-repo CI checkout (a workflow edit, and fragile); publishing now (the owner deferred npm).
  - **Pushed 2026-12-06 (5f65110) after the owner's "test it and push".** The first run failed 4 tests: the Fleet page spec's DeckState stub lacked `freshness()`, and the `<svz-fleet>` stub was order-dependent (spec files share a worker and module cache, each with a fresh DOM, so app-shell specs reaching the Fleet page registered the real element first). Fix: `src/test-setup.ts` (angular.json `setupFiles`) defines the stub before every spec file. Rejected: per-spec `beforeAll` (missed the app-shell specs); mocking `@swarmviz/elements` (mocks leak across a shared module cache). 537/537 locally (3 runs); CI, gitleaks and commit-identity green.
  - Known: the initial bundle is 590 kB, above the 500 kB warning budget (the 1 MB error limit is not hit); lazy-loading the stage is proposed.
  - SwarmViz API gaps are in docs/handoffs/DCK-031.md: no adapter clock option, no snapshot/hydrate helper, no intrinsic element height, no `prefers-color-scheme`.
  - Reversible.
- 2026-11-30 (owner: tour card flashes top-left for a frame in Edge before centering): the card rendered at the default plate (8, 8) until the next animation frame measured it. Fix (commander, trivial): the tour host carries `unplaced` until the first measurement and its layer stays at opacity 0 with no transition, so it can still be measured and focused. Spec added. Rejected: visibility:hidden (blocks the focus move). Reversible.
- 2026-11-30 (owner: an intro before step 1 for people given the link directly): DCK-029 on sol worker …b9621e07d033. A targetless "Welcome to SwarmDeck" step opens both tours (replay 7, live 6) with an "About this project" link to the repo; Next reads "Start tour". Rejected: a separate welcome modal (second dismissal and storage key). Reversible.
- 2026-11-30 (owner: Pages did not load): the 26ccfeb publish was built from Git Bash, whose path conversion turned `--base-href /swarm-deck/` into `C:/Program Files/Git/swarm-deck/`. Rebuilt from PowerShell and republished (gh-pages c7dbc10); verified logged out at https://jggcabana.github.io/swarm-deck/. Rule: build the Pages demo from PowerShell (or set MSYS_NO_PATHCONV=1) and check `<base href="/swarm-deck/">` in index.html before committing gh-pages.

- 2026-11-30 (owner: tour showed 6 stops from Overview, 4 from Fleet, fewer on mobile; "provenance" is jargon): DCK-028 on sol worker 01a22b93…d25476e. Cause: steps were filtered to targets present on the current page (attention and lines exist only on Overview; rail and scenario can be hidden on phones). Chosen: Tour always opens on Overview (query kept) and the step list is fixed per mode; a hidden target shows the card without a spotlight. Rejected: per-page tours (more copy, counts still vary). Commander rewrote tour copy in plain language. Reversible.
- 2026-11-30 (owner: READMEs too technical for a director audience): README now leads with the practical case, a proof-of-concept status line, how it was built (software factory) and What's next (v2, agent-native); the technical material is kept under "For engineers". Same change in SwarmRelay. Profile README published at jggcabana/jggcabana (public, no employer names or metrics per D2). Reversible.

- 2026-11-29 (owner ask: a first-time tutorial with focused elements and overlay tooltips, with clear live/simulation bounds): DCK-027 on sol-b. The design comes from Impeccable's onboard playbook, which already names this pattern as the guided tour. It is in-house with no dependency: a spotlight rectangle with a scrim shadow and a band-material sign card, anchored on desktop and docked above the service dock below 768 px. There are two tours (replay, 6 steps; live, 5 steps), selected by deck.live() and remembered separately. Absent targets are skipped, never fabricated; live copy and targets are boundary-tested. Recorded in ADR 0004 and the surface brief.
  - Rejected: Driver.js or Shepherd (a dependency, and a look that fights the band world), one shared tour with mode copy (blurs the boundary), a sandbox tutorial mode.
  - Shipped: sol-b at 49d91a1. Orchestrator fixes (e82b470 and after):
    - Escape and Tab are scoped to the card. The non-modal card took Escape from an open menu.
    - The tour is idle once offered, and its target check is cheaper. Its per-mutation computed-style walk pushed App specs past their timeouts on a slow machine.
    - The step list re-resolves on each move. A live tour started at "No devices registered yet" kept only 3 of 5 steps after a device joined.
    - Shell specs mark both tours done; the tour has its own spec.
  - Verification: 517/517; both builds, smoke and the detector (0 primary) pass. Browser checks:
    - Live, against a real local agent: 5 of 5 steps on target; completion stored under the live key only.
    - Replay: auto-starts separately; 6 of 6 steps; Play works through the spotlight.
    - Phone 375: the card docks above the dock; 4 steps, because the rail and picker are hidden behind the menu; no horizontal scroll; Escape returns focus to the Tour trigger. Both themes.
  - Not verified: real-pointer clicks through the spotlight (scripted clicks only); a screen-reader pass.
  - Reversible.

- 2026-11-29 (owner: "yes, make public both, then publish pages"): jggcabana/swarm-relay and jggcabana/swarm-deck are public. Pages publishes the replay-only demo build (`ng build -c demo --base-href /swarm-deck/`, gitleaks-clean dist, no LiveSource, relay fetch or bearer code in the bundle) to an orphan `gh-pages` branch, built locally from main 60a8cb5. Hash routing, `.nojekyll`, and a 404.html copy of index.
  - Rejected: a Pages deploy workflow. It would add a hosted workflow outside the scanning-only workflow authority; the branch publish needs no workflow change.
  - Republishing is manual: rebuild with the same command and commit to `gh-pages` (C:/src/.worktrees/deck-pages).
  - This supersedes "Public Pages publication [park]" under open questions. Public visibility is hard to reverse (forks and caches persist).

- 2026-11-29 (evening): dashboard polish shipped to main. DCK-026 (sol-a, fcdabfa): no `#scenario` picker in the live DOM, mode-aware skip link and menu aria-controls, and `app.boundary.spec.ts` pinning replay-only selectors. DCK-024 (sol-a, 19164e1): fluid replay cursor and drag previews. DCK-023 (sol-b, 584de75): heartbeat marks, arrival flashes and LIVE_FRESHNESS 90 s. DCK-025 (sol-b, e45642f): Overview topology (stretch, kept).
  - Orchestrator review fixes: DCK-024 pressed-track pause removed (unasked behaviour change); the DCK-024 drag spec ran Angular's zoneless rAF callback instead of the drag's (it now runs every queued frame); DCK-023 tokens for rows hidden by a filter flashed when revealed (tokens now expire after the 800 ms arrival window, ba2fb3f); the DCK-024 frame loop re-ran per event (it now tracks only whether to run).
  - Kept the live dock's "Recorded runs" link: a full navigation to `?replay=`, so a page is always wholly live or wholly replay (ADR 0003 line).
  - Verification: npm test 507/507; ng build and -c demo PASS; smoke PASS; detector 0 primary (3 advisories); mirror PASS; diff check PASS. Browser, live against run-live -LocalAgent with a throwaway synthetic bearer: no picker, LIVE plate, one heartbeat gives one sweep (Fleet and dock pill), a new event row flashes, initial load and filter reveal do not, 390/768/1440 with no horizontal scroll, both themes. Replay: picker present with Live plus recordings; frame-by-frame cursor positions fall between events.
  - Not verified: visual smoothness at full frame rate (the browser pane was hidden, so rAF ran at about 2.5 fps; positions were correct per frame); reduced motion in the browser (specs only).
  - P3 follow-ups: with one machine, the topology leaves empty space below the relay; topology nodes have duplicate tab stops (SVG and list).
  - Reversible.

- 2026-11-29 (evening, dashboard polish): heartbeat volume is Option A tonight, Option C (relay coalescing) as a later brief. Relay REL-027: the agent beats every 30 s and run-live's offline window is 90 s. Deck: live freshness 90 s (LIVE_FRESHNESS); replay keeps 30 s so the recordings read the same.
  - Rejected B (stop journaling heartbeats): it breaks event-only derivation and the v0.1 contract. C deferred: a contract note and concurrency-sensitive code before going public.
  - The UI motion keys on heartbeat freshness and timestamps, never on pulse counts or timers, so C later changes only the relay.
  - Briefs: DCK-023 (alive marks, events flash in, live freshness; amends ADR 0002 and DESIGN.md motion rules per the owner's override) on sol-b; DCK-024 (fluid replay seek, replay files only) on sol-a; DCK-025 (topology, stretch) on sol-b after DCK-023; DCK-026 (owner ask tonight: no `#scenario` picker in the live deck, plus a boundary spec) on sol-a after REL-027.
  - Write paths are disjoint across concurrent briefs (DCK-026 owns the app shell, DCK-024 owns replay-controls/route-strip, DCK-023 owns features and the dock).
  - Scope expansion (delegated): DCK-023 gains src/app/app.live.spec.ts, limited to the live offline-timeout expectations (35/65 s) that the 90 s live freshness invalidates. sol-b reported it BLOCKED, correctly. DCK-026 also edits that file; the orchestrator resolves the overlap at merge. Rejected: keeping a 30 s live timeout, which would mark 30 s agents offline between beats.
  - Reversible.

- 2026-11-29: DCK-022 (sol-b) merged at 4bdc70f. T-022F at a173708: live heartbeat and progress ages use the wall clock (Fleet, inspector, Overview, Tasks).
  - Tests 484/484, smoke PASS, detector 0 primary.
  - Browser-verified against a real Relay.Agent on this host.
  - Peer-session messages asking for a dual-agent DCK-021 critique and the old test fixes were stale. The owner answered "Single-context run" directly in this session, and those tests were already fixed and pushed.
  - Reversible.

- 2026-11-29 (owner correction): live is live. Live shows only real enrolled devices; mocks, feeders and recorded runs exist only in replay. DCK-022 removes the simulation wording from live and adds a boundary guard: any simulated event on a live stream raises a loud alert. Relay counterpart: REL-026, which gives run-live a relay only and adds the real Relay.Agent. Reversible.

- 2026-11-29: DCK-021 (sol-b) merged at e8f36b7 after one rework round. P1: the phone expanded sheet didn't grow. The orchestrator's browser check passed: desktop in both modes, Escape, padding sync, the phone bar 48 px (was 184), the sheet 160 px, no horizontal scroll, both themes. Detector 0 primary.
  - End-of-run tests: 452/462. T-021F (sol-b) was spec-only (harness mounting, realistic heartbeats, position text) with no assertion weakened and one added. Result: 463/463. Smoke PASS, mirror PASS, gitleaks PASS. Fixes at 9a5c2af.
  - DCK-021 Impeccable sign-off: the owner chose a single-context run, marked DEGRADED; reports are in `.impeccable/critique` and `.impeccable/audit` (local runtime state, git-ignored).
    - Critique 30/40, every heuristic at 3. Audit 16/20. No P0 or P1.
    - Detector 0 primary findings on the source and on the rendered pages at 1280 and 390; 1 accepted advisory, flat-type-hierarchy.
    - Dock contrast 13.9:1 to 20.3:1; touch targets at least 24 px; the collapsed dock exposes only visible controls; reduced motion zeroes the durations.
    - The gates pass.
  - Pushed after the sign-off.
  - Reversible.

- 2026-11-29: DCK-020 (sol-b) merged at 0f7e3c7 after one rework round on orchestrator review.
  - P1-1: LiveSource stalled forever on any event the reducer declined. Fix: a separate fetch cursor from `nextAfter`; the reducer's diagnostics are kept; invalid events are skipped and counted.
  - P1-2: any non-connected state replaced every view. Fix: "Connecting…" first, then "Relay not connected" only before the first data. After that, an alert band appears and the views stay.
  - Scope check PASS (40 paths); `ng build` and `ng build -c demo` PASS.
  - Live browser check by the orchestrator, against Relay main c1cc561 `run-live.ps1`, with a synthetic bearer through the proxy:
    - Relay down: "Relay not connected", a recorded-runs link, no KPIs. PASS.
    - Relay up: Live · connected, 2 machines, "Live relay · simulated work", tasks flowing (5 done, 1 leased within about 30 s). PASS.
    - shelf-mini simulator killed: Offline with "Heartbeat timed out" after about 40 s, and new leases stopped. PASS.
    - Light and dark themes. PASS.
    - `?scenario=recovery#/overview?at=50` rewrites to `?replay=recovery`, keeping the route and `at`. PASS.
  - Nits handed to DCK-021, the dock that replaces the pill:
    - the pill shows a lowercase state word, and reads "lagging" when the relay was never connected
    - completed tasks show "75 of 100" progress, because the simulator's last progress report is 75 (a Relay simulator nit, not Deck)
  - The no-devices state is not exercised: run-live enrolls both controllers at start. Specs cover it.
  - Reversible.

- 2026-11-29 (owner ask, relayed by the planning session): `<app-replay-controls>` becomes an unobtrusive floating widget, with Impeccable deciding the UI. The work is a new brief, DCK-021, which depends on DCK-020.
  - Rejected: folding it into DCK-020. sol-b is already editing replay-controls.ts and route-strip.ts, and widening a running brief is scope creep.
  - The Impeccable decision pass ran on main 9fe81f5. It was degraded single-context, because the owner's no-Claude-subagents rule rules out the dual-agent method for a decision pass. Evidence: detector, 0 primary findings and 1 known `rgb(0,0,0)` false positive. Browser measurements: the sticky masthead is 184 of 844 px at 390, and the band plus the bar take about 125 px on desktop.
  - The decision is the "service dock". The band stays alone at the top and is no longer sticky. The transport or live status moves to a band-material dock fixed at the bottom: bottom-right of the work column on desktop, a full-width bottom bar and sheet on phones. Collapsed is one row; expanded holds the route strip and the rest of the controls. Content padding follows the dock's height, so nothing is covered. This resolves DCK-019 D1.
  - Rejected: a slimmer sticky top bar, a draggable panel, auto-hide on scroll, putting the controls in the rail, glass or blur.
  - Recorded in `.impeccable/surfaces/src-app-app-html.md` ("The service dock") and DESIGN.md (a planned entry, rewritten from the build, per Impeccable's document-from-build rule).
  - The DCK-021 verdict pass is the full dual-assessment gate: detector 0 primary, audit at least 16/20 with no P0 or P1, every critique heuristic at least 3.
  - Order: DCK-020 merges, then DCK-021 goes to a sol worker, then the tests, the browser check, and the LAN check last.
  - Reversible.

- 2026-11-29 (owner, in a back-and-forth planning session): Deck is a live monitor first; see ADR 0003.
  - Chosen:
    - Live is the default at `/`, through LiveSource polling the relay's `/events` every 1 s via the `ng serve` proxy (`/relay/*`, which adds the operator bearer from an env var; localhost only).
    - Replay is opt-in with `?replay=`; old `?scenario=` links redirect.
    - `ng build -c demo` is replay-only for Pages, with live compiled out.
    - Honest states: no silent fallback, "Relay not connected" and "No devices registered yet", no green KPIs, a Live pill, the "simulated work" label.
    - A wall clock drives the stale, offline and stall selectors in live mode.
  - Rejected:
    - `?scenario=live`.
    - A route restructure or a landing hub. The owner proposed one and then walked it back after an adversarial review.
    - SSE or websocket.
    - A hosted relay (hard gate).
    - An enrollment UI in Deck.
  - Brief: DCK-020. Relay counterpart: REL-024.
  - The demo is host-only, with two local simulators. The second-laptop LAN check is the owner's last activity, not part of the demo.
  - Reversible.

- 2026-11-29 (owner: test and fix on the sol workers, no Claude subagents):
  - sol-b ran T-019B on main, read-only: ng build, smoke (fleet 146, recovery 97, synthetic 105), sync-skills -Check and diff check all pass.
  - sol-a ran T-019A in a worktree. The first run was 425/426. The one failure was the inspector spec: jsdom does not implement `inert`. The fix models the attribute reflection in the spec only; no production change and no assertion weakened. The final run is 426/426.
  - The orchestrator reviewed the diff, fast-forwarded main to 7c40db8 and pushed. Hosted CI, gitleaks and commit-identity are green.
  - The worktree and branch were removed, with the junction unlinked first.
  - Reversible.

- 2026-11-28: DCK-019 was merged into local main at fba6958 as a fast-forward, after an independent Opus review (Accept with fixes) and two Opus rounds of implementation.
  - Round 1, 159f765, covers F1 to F21; round 2, a75e5e1, covers the review and verdict items R1 to R15.
  - Verdict pass at 159f765 (dual-agent): critique 30/40, every heuristic at 3; audit 17/20. The audit's one P1, the Inbox receipt link target size (it predates DCK-019), was fixed in round 2. The orchestrator verified it in the browser: 24px targets, no overlap. The orchestrator also checked R4 (attempt field) and the D/S/A bullets in the browser. A re-score after round 2 was skipped to save cost: round 2 only removed residue and changed no structure.
  - Deviations accepted on the reviewer's rulings: D1 caption (follow-up), D2 inert instead of a dialog, D3 15s threshold, D4 frontier onset (follow-up), D5 one approvals line, D6 global cause rank.
  - The Usage point overlap at 390 is accepted under the WCAG 2.5.8 equivalent-control exception: the replay slider and the chart's arrow-key roving reach every event.
  - The diff is 1,289 src lines against a budget of 1,800.
  - Not pushed: by owner instruction no tests ran, and the rule is to push only after verification. The owner runs the suite, then pushes.
  - The DCK-019 worktree and branch were removed with the junction unlinked first.
  - Reversible.

- 2026-11-28: Impeccable gates were run on the finished deck at main f57a25a by the dual-agent method (Opus A and B, plus an Opus code-audit leg). Before scores: critique 26/40, up from the 19/40 baseline, with P1 2 and heuristics 1, 2, 4 and 8 at 2; audit 13/20, with P1 2. The detector found 0 primary findings and 4 advisories: three `rgb(0,0,0)` false positives (the static scan does not resolve Angular styleUrl) and one real 2px radius. The gates fail, so the findings go into DCK-019. Decisions:
  - The 2px cursor radius becomes `--radius-round`, with no new token. On a 4px bar it renders the same.
  - Machine bullets use the first letter of the machine name. The shipped machines give D, S, A and C, with no collisions.
  - flat-type-hierarchy is accepted. DESIGN.md's 1.2 scale is deliberate, per the type-specimen raise.
  - The replay performance finding is P2, not P1. It is projected from code, not measured. Shipped runs are 146 events or fewer, and a seek takes about 10ms. DCK-019 removes the timeline and checkpoint copies and coalesces drag seeks. The reducer copy-on-write rewrite and the 5,000-event benchmark are deferred: no 5k path exists without new code, so they are rejected for this pass.
  - Implementers and reviewers run no tests, by owner instruction. The owner runs the suite at the end.
  - Reversible.
- 2026-11-28 (Task 1, owner approved): removed 13 merged worktrees under C:/src/.worktrees. That is 11 swarm-deck ones (dck-012 to dck-018b and fix-tests) and 2 swarm-relay ones (rel-023 and fix-hash). Each node_modules junction was unlinked first with a non-recursive delete, and C:/src/swarm-deck/node_modules/@angular/core was verified after each. The 13 merged local branches were deleted with `git branch -d`, and the worktrees were pruned. Remote branches were left alone. Not reversible locally, but every branch tip is on main.

- 2026-11-28: The owner asked to test and fix.
  - First run: deck 410/413 and Relay 403/405.
  - Fixes:
    - The orchestrator's own overview.spec merge resolution was broken (one regex collapsed three hunks); it was redone from a three-way merge-file.
    - Stale synthetic names in two specs.
    - Non-controller roles now read Worker, not bare Agent.
    - A spec that mutated memoised data was made immutable.
    - Relay's provenance scriptSha256 fields were corrected to the committed LF bytes. The REL-023 worktree held CRLF at record time; events and eventsSha256 were unchanged.
    - A trailing blank line in a fixture.
  - The sol workers hit their Codex usage limit (reset 23:05), so the orchestrator finished their half-done fixes.
  - Final: deck 413/413 and Relay 405/405 plus 4/4; deck smoke, mirror and detector pass (advisories only). Both repos pushed; hosted CI green.
  - Reversible.

- 2026-11-28: Lanes merged with no test runs, by owner instruction:
  - DCK-012 (Overview), DCK-013 (Fleet), DCK-014 (Tasks), DCK-015 (Inbox and Events), DCK-016 (Usage).
  - DCK-017 part A (seek checkpoints, glossary, CI detector step, spec debts) and part B (the orchestrator's 25-finding design pass from impeccable shot captures, alias removal, DESIGN.md).
  - DCK-018 parts A and B (the Pantry story).
  - The orchestrator resolved the merge conflicts: Pantry names combined with the part B formats, in replay-source, usage, overview, tasks, failure-states and app specs, plus scenarios.ts.
  - Owner ask: meaningful simulation names. The commander designed the Pantry story (SwarmRelay REL-023: den-tower, shelf-mini, attic-laptop, board items PAN-101 to PAN-306, four fleet acts in demo/STORY.md). sol-b implemented it and re-recorded from clean commits (fleet 146 events, recovery 97).
  - Not run: the full test suite, smoke, the Impeccable audit and critique gates, the browser checks, and hosted CI. Nothing is pushed.
  - Reversible.

- 2026-11-28: DCK-012 scope expansion: replay-source.spec.ts is added to write_paths, only to migrate the incident onset and cluster assertions that the same-timestamp onset rule changes (sol-a reported it BLOCKED). There is concurrence: DCK-011 review ruling 3 required the onset rule in DCK-012, and this spec migration is its direct consequence. Reversible.

- 2026-11-28 (owner instruction): skip tests until the end. The owner runs the suite. Work is queued to the two live sol workers (sol-a and sol-b) instead of orchestrator subagents. As a result:
  - DCK-011 is merged locally at 5039ec8 after rework round 2. The final deep re-review and critique verdict were cut off by the usage limit and are deferred to the end-of-run verification. Round 2 addressed every open finding (critique 29/40 before round 2; audit 16/20).
  - Nothing is pushed until the owner's test pass.
  - DCK-011 deviations accepted:
    - The global Home shortcut was removed; Home works on the slider only (reviewer ruling R-a).
    - Slider seeks are not announced twice in the live region (ruling 1).
    - The cursor is placed with `left`, not transform, because the transform version overflowed the page.
    - Single-key shortcuts have an on/off switch (WCAG 2.1.4).
  - Queued: seek checkpoints, the generation-guard spec and slider chatter go to DCK-017. The same-timestamp stall onset rule goes to DCK-012.
  - Owner decision on the Relay question (2026-11-28): the stall clock keeps running during approvals. There is no contract change and no deck exemption. DCK-012's same-timestamp onset rule only removes ordering flicker; a real stall during an approval wait still shows as stalled.
  - Lanes: sol-a builds DCK-012, then 014, then 016. sol-b builds DCK-013, then 015. Each brief has its own worktree and branch; the orchestrator merges and resolves conflicts. New selectors live in feature-local files. The shared `effectiveStatus` was added by the orchestrator in `shared/ui/effective-status.ts`.
  - DESIGN.md moves from DCK-012 to DCK-017.
  - Reversible.

- 2026-11-28: DCK-010 merged at 65b60a0. The independent review accepted it with no P0 to P2 findings. Impeccable audit 17/20; the detector found nothing; 293 tests pass.
  - The diff was 969 lines against a budget of 600, which is 1.62x and over the 1.5x stop. The reviewer concurred that the overrun is justified (443 of the lines are specs), so this is not a self-approval.
  - Implementer decisions accepted: --border is aliased to a 3:1 --edge token, focus and selection use ink, a neutral status tone was added, and the inspector output is named `closed` rather than the brief's `close`, to avoid shadowing a native DOM event.
  - Orchestrator inline P3 fixes: the size floor on `.data`, the contrast of the meter track, and the UNKNOWN constant.
  - Deferred to DCK-017: the tokens.spec completeness checks.
  - Browser check: both themes render, with no console errors and no overflow. Reversible.

- 2026-11-28: DCK-009 merged at 8fd05a4. The independent review accepted it with fixes and found no P1. The orchestrator fixed all three P2s before the merge: a blank CRLF line at the end of .gitignore, the review gates missing from the briefs, and expected_diff budgets that were too low. It also fixed the five P3s. Baseline critique: 19/40, Poor, with one P0 (the overview reads healthy while the fleet is not). Its findings are folded into the DCK-010 to DCK-017 acceptance. Reversible.

- 2026-11-28: DCK-009, the operator UX redesign with Impeccable, was approved by the owner as a plan in session. Impeccable skill v4.11.1 (engine 0.1.31) was installed by the owner globally, with no hooks and with telemetry off. Live Mode is never used, because its Apply can spawn an agent with bypassed permissions.
  - PRODUCT.md is written, with inferred facts labelled. The init interview and the direction decision page were not presented: CLAUDE.md delegates both choices.
  - The Impeccable roll (seed a995b8b795266c85) assigned a transit-information world, and the assigned direction was taken. The challengers' verdicts and raises are recorded in `.impeccable/surfaces/src-app-app-html.md`.
  - ADR 0002 supersedes plan 05's Monospace Web direction. Briefs DCK-010 to DCK-017 are written.
  - Plan corrections:
    - DESIGN.md is written from the built world at the end of DCK-012, not before the build, as Impeccable's new-work rule requires.
    - No baseline DESIGN.md was written; the baseline critique stands in for it.
    - The redesign no longer waits for Next items 1 and 2. Item 1 is upstream Relay work. For item 2, Relay main has REL-022 merged, but Relay's working tree holds uncommitted changes to the recovery recording, so the re-import stays queued until Relay commits them. The wire contract is unchanged, so neither item blocks UI work.
  - Rejected: a project-level Impeccable install (it breaks the sync-skills mirror), installing hooks, and polishing the old look.
  - Reversible.

- 2026-11-28: DCK-006 independent review Accept (no P1/P2; 229 tests, build, smoke, mirror, diff check). The orchestrator fixed P3-1 inline: the spec now pins the Relay commit, sha256 and stream id as literals. Merged. Recordings come from Relay main (fleet REL-018 @ ddc9d69, 148 events; recovery REL-009 @ 326b354, 97 events), not from the unmerged REL-022 re-records. The brief was amended: the default is the REL-018 fleet run, not REL-009. Scope expansion approved under delegation: app shell scenario switcher, validator, import script, smoke and launch config. Recordings use `synthetic: false` (real Relay output; the label says simulated workers). Found contract drift: Relay emits commander acks with commander/commander context, and Deck accepts that exact pair besides omitted context, with nothing else loosened. Rejected: editing docs/contracts here, or rewriting the recording. The deferred reducer P3s stay deferred, because no recorded data exercises them. Reversible.

- 2026-11-27: Hosted CI had failed on every push since the REL-021 scripts landed. The new lowercase-drive hook case throws on the Linux runner. The orchestrator had checked only local gates and did not check hosted CI after pushing; that is corrected, and hosted CI is now checked after every push. Fix: the case is a no-op off Windows; local 55/55. Gitleaks and commit-identity passed throughout. Reversible.

- 2026-11-27: DCK-005 (labeled static build and smoke) and DCK-008 (contract copy refresh from Relay c2ea7a2 plus fleet reducer) accepted by independent review and merged. Main: 220 tests, ng build, smoke, mirror. Reversible.

- 2026-11-27: Adopted plan 12. The scope fields and agent rules are in place, and the open briefs were backfilled with out_of_scope, expected_diff and origin. Ported swarm-relay's accepted REL-019 scope check, hook and CI step byte-for-byte (DCK-007, merged c424ac9: 140 tests, ng build, scope tests 38/38 and mirror PASS; independent review Accept). The REL-019 P3s are inherited; fix them upstream, then re-port. Reversible.

- 2026-11-27: DCK-004 accepted by independent review (no P1 or P2; 140 tests) and the orchestrator browser check (105-event, 3-machine, 7-agent replay; stall, offline, requeue, exhaustion, approval pending then resolved, Communications populated). The orchestrator fixed inline the orphaned '/ worker' label, now 'Worker state:'. Merged.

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
