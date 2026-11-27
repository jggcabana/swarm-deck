# DCK-011 review (reviewer-deep)

- Base: 3b50d35b18610e063e7f40ec9143f126d4b987a6 (main tip, unchanged since branching)
- Head reviewed: b0ad78447943fc76fbfee49f67533e370d4c4d51 (feat/dck-011-shell; 4 commits: 5161d07, f551372, b186439, b0ad784)
- git merge-tree --write-tree main HEAD: clean, tree c48986dc1218cb253f350e1e25c778270651bd4a.

## Scope and creep
I read the brief (out_of_scope, expected_diff 850) before the diff.
- `check-scope.ps1 -Brief docs/assignments/DCK-011.md -Base main`: PASS (16 paths). Name-status shows 5 adds (app.routes.ts, app.state.ts, incidents.ts, incidents.spec.ts, route-strip.ts) plus the handoff, and 10 modifies. There are no renames or deletes, and every path is inside write_paths.
- out_of_scope: zero diff lines under src/app/core, docs/contracts, features/{overview,topology,communications,tasks} and src/styles.css. No live transport and no operator writes. Nothing listed in out_of_scope was built.
- Changed lines match the handoff: 1,193 excluding the handoff (1,360 including it; 1,169 added and 191 removed across 16 files). 494 of them are spec lines.
- Diff vs expected_diff: 1,193 / 850 = 1.40x, under 1.5x and reported. Nothing needs cutting for budget. Every item in the reverse list either maps to a bullet or is an accessibility obligation of one (route titles for WCAG 2.4.2, focus to main on route change, pointer drag as part of being a slider, Reload per the surface brief's closed-replay state). "Open Fleet" on Usage is the optional action of the DCK-010 EmptyState primitive, so it is part of "Usage shows an empty state". It is not separate behaviour. There is no speculative abstraction.

## Verification (re-run by reviewer at b0ad784)
- `npm test -- --watch=false`: PASS (21 files, 314 tests; no warnings in the log).
- `npx ng build`: PASS. Initial bundle 319.60 kB raw / 83.93 kB transfer, no budget warnings.
- `pwsh ./scripts/sync-skills.ps1 -Check`: PASS ("Skill copies match").
- `git diff --check main` and `git diff --check main...HEAD`: PASS.
- `pwsh ./scripts/smoke.ps1`: PASS (148 / 97 / 105 events).
- `impeccable detect --json src/app`: `[]`.
- Rendered checks (beyond the handoff, which marked browser review NOT-RUN):
  - Setup: dist built from head, served on 127.0.0.1 only. I drove headless Chrome (Windows) over a loopback CDP session using scratch scripts outside the repo. Nothing was committed or left running.
  - `impeccable shot` at 390x844 and 768x1024, plus Chrome screenshots at 1440 in light and dark.
  - A URL detector scan returned one advisory, flat-type-hierarchy (largest step 1.19:1). That ratio is the 1.2 scale pinned by the surface brief, so it is justified. There are no primary findings.
- Probes of `seek()` against the real `replay-source.ts`, bundled with esbuild into the scratchpad:
  - Stale tick: a clock whose cancel() does nothing still cannot advance after seek, because the generation guard holds.
  - Seek-then-play schedules the next tick at delay(n to n+1). Ended, then seek, gives paused, and play then works.
  - `subscribe(afterSequence)` after a seek back rejects watermarks above the new cursor and replays the catch-up correctly.
- Browser review at all widths in both themes, and the /impeccable critique gate: NOT-RUN by me. The critique is orchestrator-owned. My audit leg is below.

## Deep checks

### 1. Seek (replay-source.ts:97-107): correct
- It validates first and throws RangeError for non-safe-integers and anything outside 0..total. A closed replay is a no-op. It calls cancelTimer(), which bumps the generation, so a stale tick is dropped even if the clock ignores cancel (probe).
- It folds only `stepReplay()` from `{0, emptyProjection()}`. Mode becomes `ended` at total and `paused` otherwise, so a seek back from ended returns to paused. It recomputes `remaining` and sends `reset(snapshot())` to a copy of the observer set.
- Interactions are all correct by probe or spec:
  - seek while playing
  - seek after ended
  - seek then play
  - seek(0) and seek(total)
  - step back at 0 (button disabled; shortcut is a no-op)
  - closed replay
  - speed change after seek
  - subscribe after seek
- The equivalence spec (replay-source.spec.ts:302) is meaningful. It covers every n, all three files and descending order, and compares cursor, playback, projection and the cloned snapshot. Map contents are guarded, and the reducer clones its state, so captured states do not alias.
  - An off-by-one changes cursor, lastSequence and timeline, so it fails.
  - A fold without the timeline fails from n=1.
  - Not setting `ended` at total fails the playback compare.
- Untested (P3-1): the generation guard against a non-cancelling clock, and the `remaining` recompute after a seek. Both are correct by probe.

### 2. Router and state: two defects
- DeckState is provided on App (app.ts:15), so there is one ReplaySource per shell (app.state.ts:57 is the only construction site). Routed pages share it through the outlet injector, destroy closes it, and navigation causes no double load.
- `at` is null while playing, so the computed value does not change per tick and the URL is written once at play start. It is not rewritten on every tick (app.spec.ts:65 and my reasoning agree). `?at=` seeks on load before the source is published.
- Defect P1-1: `?scenario=` does not stay in location.search in a real browser.
- Defect P2-1: `?at=` stops mirroring the deck after history navigation.

### 3. Keyboard and assistive tech: mostly correct
- Shortcuts are ignored:
  - with Alt, Ctrl, Meta or Shift held, or on a defaultPrevented event
  - in input, textarea, select and contenteditable
  - on the slider, and in the two scrollable `[role=region][tabindex]` panes
- Space keeps its native activation on buttons, links and summary.
- The slider has role, label, valuemin/max/now/valuetext and aria-disabled. It handles the arrows, PageUp/PageDown by 10, Home and End, prevents default on each, and the shortcut handler does not double-step (spec:466).
- The stops are buttons in a labelled list, each with a full sentence and the event number.
- The live region is role=status, present at first render, and written only on pause, step, step back, reset, an incident stop, and playing-to-ended.
- The skip link is the first element and the first focusable element of app-root.
- The rail disclosure has correct aria-controls and aria-expanded and closes on navigation. At 390 px it renders as a menu button with the rail hidden.
- Defect P1-2: the scenario select.

## Acceptance to trace
| Acceptance | Evidence | Result |
|---|---|---|
| 1. Hash router; six routes mount existing views; Usage empty state; ?scenario= preserved across navigation | app.spec:47 (every route, redirects); ?scenario= preservation is asserted in the handoff trace ("routes change only the hash") but not tested, and it fails in Chrome (P1-1) | FAIL |
| 2. Band (wordmark, scenario select, mode plate with commit/count or Synthetic); rail with counts, aria-current plate; disclosure under 768 px | app.spec:47, 90, 128, 162; rendered at 1440/768/390 | PASS, but the select fails WCAG 3.2.2 (P1-2) |
| 3. Bar: play/pause, step, reset, 1x/2x/5x, "Event n / total" with time; slider keys; focusable stops; pure incident selector over three scenarios | spec:362-498; incidents.spec (pinned per file, raw cross-check, violation fixture, freshness, purity) | PASS (stop overlap P2-2) |
| 4. ?scenario= in location.search; ?at=/?node=/?task= in the hash query | app.spec:65 proves ?at= is in the hash. Chrome shows ?scenario= is removed from location.search on load | FAIL (P1-1) |
| 5. seek folds stepReplay; seek(n) == n steps for every n in three scenarios; reset(snapshot); out-of-range rejected | spec:302, 328, 350; probes | PASS |
| 6a. Space/Left/Right/Home outside text inputs; step back is seek(cursor-1); popover | spec "takes Space..."; spec "plays and pauses..." (spy) | PASS |
| 6b. ?at= seeks on load and is kept in the URL while paused | app.spec:65, 84. After browser Back the URL shows a stale at (P2-1) | PARTIAL |
| 6c. Skip link first in the DOM | app.spec:162 | PASS |
| 6d. Sticky bar | spec:414 (computed sticky) | PASS |
| 6e. Polite position only on pause, end and seek | spec:414; slider seeks exempt (ruling 1) | PASS |
| 6f. Mode plate not button-styled, shown once | app.spec:47; render shows type on the band with no box | PASS |
| 7. Specs select by role and data-*; SIMULATION / REPLAY asserted on every route | app.spec, failure-states.spec | PASS |

Reverse trace: every new export, route, flag and behaviour in the handoff's reverse list maps to a bullet or to an accessibility obligation of one (see Scope). Nothing is unmapped.

## Rulings on the flagged items
1. **Slider seeks not announced through the live region: ACCEPT.**
   - A focused slider's aria-valuetext is what assistive tech speaks on a value change. Pointer presses focus the track, which has tabindex 0. Writing the live region as well would speak twice per arrow press.
   - The bullet's intent (no per-event chatter; the position is spoken on deliberate moves) is met. Record it in NOW.md Decisions as a disclosed deviation from the literal bullet.
   - Residual risk: P3-4.
2. **Overlapping stop hit areas: ACCEPT the clustering proposal, and do it in this rework (P2-2).**
   - In Chrome, a tap on the centre of the #65 mark seeks #67 at 768 px and #69 at 390 px, and a tap on #67 seeks #69 at 390 px. At 1440 px every stop hits itself.
   - This is mis-activation on the default scenario, not just a small target, and the stop's sentence is only a hover title.
   - It is not a strict 2.5.8 failure, because the slider plus the step buttons reach every event (the equivalent-control exception). So it stays P2, not P1.
3. **Synthetic `review` Stalled at #72: not a DCK-011 defect, and not a core bug by the contract's rules.**
   - task-lease-v0.1.md:46 counts stall from the last accepted progress and says heartbeats do not reset it. It has no exemption for approval waits.
   - The deck's 15 s threshold (Relay's default is 120 s) makes the gap visible. The last progress was at 14 s, and busy is restored at 30 s.
   - The one-event flicker is a serialization artifact: #71 ApprovalResolved, #72 AgentStatusChanged busy and #73 TaskProgressReported share the timestamp 00:00:30.
   - The incident is faithful to what the deck shows at #72. Two queue items:
     - (a) A contract-neutral deck rule. Evaluate time-based states (stall, offline) only at the last event of a same-timestamp batch, in one shared onset helper used by DCK-012's `selectAttention` and by `selectIncidents`. DCK-012's write_paths exclude features/replay, so the orchestrator should either add `src/app/features/replay/incidents.ts` to DCK-012 or adopt the helper in DCK-017 (which has features/**). `effectiveStatus` (the worker-state override) does not address this.
     - (b) A SwarmRelay contract question: should an approval wait pause the stall clock? Do not diverge locally (AGENTS.md: contract changes go to SwarmRelay first).

## Findings

### P1
- **P1-1: `?scenario=` is stripped from location.search on load and on every navigation.**
  - Where: app.config.ts:6 together with src/index.html:7 (`<base href="/">`). Consequences: app.state.ts:28 and app.ts:63-64.
  - Cause: Angular's HashLocationStrategy prepares URLs as `'#' + path` (`@angular/common` _common_module-chunk.mjs:38-48). `history.pushState`/`replaceState` resolve that against document.baseURI (`/`), not the document URL, so the query string is dropped. The initial navigation's replaceState already does this.
  - Evidence (Chrome): loading `/?scenario=synthetic#/fleet?at=60` shows Synthetic, but within about 60 ms the href is `/#/fleet?at=60`. A reload then opens the default fleet run and applies `?at=60` to it ("Event 60 / 148"). Rail hrefs (`#/fleet?at=40`) also lose the scenario when opened in a new tab.
  - Impact: this breaks acceptance bullets 1 and 4. Sharing, reload and the load-failure Reload button all silently switch the scenario.
  - Why the specs miss it: TestBed never resolves real history URLs against a `<base>`, so the property is asserted (handoff trace rows 2 and 10, "routes change only the hash") but not tested.
  - Fix (inside write_paths): provide a `LocationStrategy` that extends `HashLocationStrategy` and overrides `prepareExternalUrl(internal)` to return `platformLocation.pathname + platformLocation.search + super.prepareExternalUrl(internal)`. This fixes push, replace and routerLink hrefs together.
  - Spec: unit-test the strategy with a stubbed PlatformLocation (`/deck/` plus `?scenario=synthetic`), and assert the rail href carries `?scenario=`. Add a browser beat to the handoff: reload keeps the scenario.
  - Alternative: remove `<base href>` from src/index.html. That is outside write_paths, so it needs an orchestrator scope decision.
- **P1-2: the scenario select reloads the page on input (WCAG 3.2.2 On Input, Level A).**
  - Where: app.html:8 and app.ts:59-61.
  - Evidence (Chrome on Windows): one ArrowDown on the focused, closed select fires `change`, reloads into the next scenario (the plate shows "Relay 326b354 · 97 events") and drops focus to BODY. A keyboard user cannot browse the options without being navigated away.
  - Fix (H84): keep the select and add an adjacent "Load" button, disabled while the choice equals the current scenario. Navigate only from that button.
  - Spec: `change` alone does not call `navigate`; clicking Load does. Update app.spec:34.

### P2
- **P2-1: `?at=` stops mirroring the deck after history navigation.**
  - Where: app.state.ts:63-66 (the effect tracks only `at()`) and :69-75.
  - Evidence (Chrome): step to 10, open Fleet, step to 20, press Back. The URL is `#/overview?at=10`, but the deck shows "Event 20 / 148" and the rail links show `at=20`. Copying the URL shares the wrong event.
  - This is an asserted property ("kept in the URL while paused") that is untested on the history path, so it must be fixed in this rework.
  - Fix, minimal: on NavigationEnd, re-run `writeAt(this.at())` so the URL always mirrors the deck. Fuller: seek to a valid URL `at` on popstate (the handoff's own proposal).
  - Spec: navigate to an older `?at=` after a step and assert the URL equals the deck (or that the deck sought).
- **P2-2: incident stops overlap and mis-activate at 768 px and below** (ruling 2). Where: route-strip.ts:34-42 and :55.
  - Fix: a pure `clusterStops(stops, total, widthPx, target = 24)` that merges stops whose centres are less than 24 px apart. A merged stop takes the worst tone, a label listing every sentence and event, and seeks to the earliest. Feed it the host width from a ResizeObserver signal, and give it a spec at 390/768/1440 widths over the fleet file.
  - Strongly recommended in this pass. If it is deferred, record it in NOW.md and queue it to DCK-017 with this evidence.
- **P2-3: each drag frame does a full rebuild.**
  - Where: route-strip.ts:88-90 and :99-101 call `seek()` per pointermove.
  - Cost: in Chrome a full seek on fleet takes 32.8 ms synchronously (21 ms in Node). That is already beyond a 16.7 ms frame on a fast desktop, and several times worse on phones.
  - Root cause: the core reducer `structuredClone`s the whole state per event (core reducer.ts:55, out of scope).
  - Fix without a second reducer path: cache checkpoint positions produced by the same `stepReplay` fold (for example every 16 events; positions are immutable) and fold forward from the nearest one. The equivalence spec still proves the result.
  - Not required for merge. Queue it to DCK-017 ("huge streams") if not done now.

### P3
- P3-1 (test gap): replay-source.spec.ts:328 proves the timer is cancelled with a cancelling FakeClock, but not the generation guard. Add a case with a clock whose `cancel()` is a no-op (seek, then play; the stale tick must not advance) and assert the first delay after seek-then-play.
- P3-2 (390 px bar): the bar wraps to transport / position and speed / Shortcuts / strip, which is 3-4 rows. The surface brief specifies transport plus position, then the strip (replay-controls.ts:85-89). Hide Shortcuts under `(pointer: coarse)` and drop the toggle's 5.5rem minimum at narrow widths so position fits on the transport row.
- P3-3 (focus not obscured, WCAG 2.4.11; unverified): the sticky bar (77-117 px) can cover a focused element after a reverse Tab scroll. Set `scroll-padding-block-start` on the page scroller to the bar height when views gain focusable rows (DCK-012/017).
- P3-4 (AT chatter and key ownership): a focused slider's aria-valuetext changes on every tick during play (route-strip.ts:29), which some screen readers will speak. Consider freezing valuetext while playing. Separately, OWN_KEYS (replay-controls.ts:9) is a fixed selector list; give it a `[data-own-keys]` opt-out before later views add arrow-key widgets (listbox, grid, tablist).
- P3-5 (handoff accuracy): trace rows 2 and 10 claim "routes change only the hash" (false in a browser; P1-1). "Under 768 px the disclosure comes right after the Menu button" is slightly off, because the scenario select sits between them in DOM order.

## Impeccable audit (shell, bar and strip; rendered at 1440, 768 and 390, light and dark)
| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | Strong: landmarks, skip link, slider semantics, labelled stops, sparse polite announcements, aria-current plate, disclosure, page titles, themed focus. One verified Level A failure (P1-2, select on input). Stop mis-activation is covered by the equivalent-control exception (P2-2). |
| 2 | Performance | 3 | Cursor and run move by transform, reduced motion zeroes durations, the bundle is lean. A full seek costs about 33 ms on each drag frame (P2-3). |
| 3 | Theming | 4 | Tokens only (no hex, rgb or hsl in the diff). Light and dark both render correctly; the band stays black in dark. |
| 4 | Responsive | 3 | No horizontal overflow at 390 (scrollWidth 390), the rail becomes a menu, and the band reflows as the brief says. Stops mis-activate at 768 px and below (P2-2). The bar takes 3-4 rows at 390 (P3-2). Touch drag has touch-action:none and pointer capture, but the gesture was not synthesized under touch. |
| 5 | Implementation integrity | 4 | Source detector `[]`; the rendered advisory is the brief's pinned scale. The transit world is coherent and the route-strip signature is built. Inline SVG icons only; mono only for data. |
| Total | | 17/20 | Good (14-17). The score gate (16 or more) is met, but the gate also requires no P0/P1, and P1-2 fails it. |

Audit severities: P0 0, P1 1 (P1-2), P2 2 (P2-2, P2-3), P3 3 (P3-2, P3-3, P3-4). P1-1 and P2-1 are functional review findings, not audit items.

Craft floor:
- Met:
  - one authored motion (the cursor transform, 150 ms ease-out, zeroed under reduced motion)
  - no pulsing
  - no glyph or emoji icons (the step back is a mirrored SVG)
  - tabular numerals in the position
  - themed focus on the band
  - one overlay shadow (the popover)
  - no gradient text, side stripes or hard shadows
  - the plate is type, not a box
  - copy names actions and errors name the recovery
- Outside this brief's scope, slated for DCK-012 to DCK-016: the mounted legacy views still show section numbers ("01 / Overview") and a KPI tile grid, both on the refuse list.

## Verdict: REWORK
The seek core is correct, and the equivalence spec is strong enough to catch an off-by-one or a second reducer path. Scope is clean and the budget is reported. Two acceptance properties fail in a real browser, though, and both are invisible to the specs:
- `?scenario=` is lost on load and on every navigation (P1-1).
- The scenario select changes context on input (P1-2, which also fails the ADR 0002 audit gate).

Required before re-review: P1-1, P1-2 and P2-1, each with a spec, plus a browser beat in the handoff (reload keeps the scenario; Back keeps `?at=` truthful). Strongly recommended in the same pass: P2-2. P2-3 and the P3s may be queued (P2-3 to DCK-017).

Re-review scope: app.config.ts, app.state.ts, app.html, app.ts, route-strip.ts and their specs.

Budget: the required fixes should add roughly 50-90 lines, about 1.46-1.51x. Reviewer-required fixes are not creep. Report the final count in the handoff; only an unreported overrun past 1.5x is a P2. Optional trims if needed: the popover's `@supports` anchor block (replay-controls.ts:73-76).

## Impeccable critique, Assessment A (orchestrator-commissioned, shell only)

Score 26/40, which fails the ADR 0002 gate: there are P1 findings, and heuristics 3, 5, 6 and 10 are below 3. Rendered detector scans at 1440 and 390 on #/overview and #/fleet: exit 0, with one advisory (flat-type-hierarchy, the pinned 1.2 ratio).
- P1: the route-strip carriage overflows the page horizontally (scrollWidth 2238 vs 1265 at the end; 505 vs 390 at 390 px).
- P1: ?scenario= is stripped (same as P1-1 above).
- P1: the scenario select changes context on input (same as P1-2 above).
- P2: incident stops overlap and are unidentifiable; their label lives only in title, and the strip reads as a media scrubber rather than the signature move. Fix: cluster stops, add a next-stop caption, filled/hollow round stops for passed/unpassed, #1 and #N termini, and [ and ] for previous/next incident.
- P2: provenance and orientation are lost on scroll and history. Fix: one sticky header for band and bar, scroll to top on route change, and scroll-margin on main.
- P3: global Home hijacks page scroll; there is no visible Ended and Play cannot restart; the 390 px bar is 3 to 4 rows; the dark band is 1.11:1 against the ground; the popover covers the strip; a 1 px vertical overflow; alert and inventory rail counts look the same.

## Re-review (round 1)

- Head reviewed: code e25df54, handoff commit 0a8951b52 (0a8951b520f2461c511e4d261bf362ed17e1eec2). Rework commits: ff22418, e25df54. Base: main @ 3b50d35, unchanged. The working tree was clean.
- Scope: `check-scope.ps1 -Brief docs/assignments/DCK-011.md -Base main` PASS (17 paths; this review file exempt). There are still zero diff lines in src/app/core, docs/contracts, the four view folders and src/styles.css, so nothing from out_of_scope was built.
- Reviewer's miss from round 0: I measured page overflow at cursor 0 only. That is why critique A, not this review, caught the strip carriage that overflowed at the last event. This round measures at the last event on every route in both themes.

### Verification (re-run at 0a8951b)
| Leg | Result |
|---|---|
| `npm test -- --watch=false` | PASS, 21 files, 317 tests |
| `npx ng build` | PASS (exit 0) with one budget WARNING: `src/app/app.css` is 4.13 kB against the 4.00 kB anyComponentStyle warning budget (132 bytes over). The handoff's "no budget warnings" is wrong (P3-7). |
| `sync-skills.ps1 -Check` / `git diff --check main` / `smoke.ps1` | PASS / PASS / PASS (148, 97, 105) |
| `impeccable detect --json src/app` | `[]` |
| Headless Chrome (loopback CDP, dist from this head, scratch scripts outside the repo, nothing left running) | Results below |

Coordinator's browser checks:
- **Reload keeps `?scenario=`: PASS.**
  - `/?scenario=synthetic#/fleet?at=60` keeps its search after load and after a rail click. The rail hrefs read `/?scenario=synthetic#/fleet?at=60`.
  - A reload stays on Synthetic at Event 60.
- **Load commits only on submit, and keeps the route and a valid `?at=`: PASS.**
  - ArrowDown on the focused select changes its value only: no navigation, focus stays put, and Load becomes enabled.
  - A mouse click on Load gives `/?scenario=recovery#/fleet?at=4` at Event 4.
  - fleet `#/tasks?at=140` loaded into recovery (97 events) ends at `#/tasks` and Event 0.
- **Back keeps `?at=` accurate: PASS.** Step to 10, open Fleet, step to 20, press Back: the URL is `#/overview?at=20`, the deck shows Event 20, and the rail links carry `at=20`.
- **No horizontal page overflow at the last event: PASS at 390, 768 and 1440.**
  - Coverage: 3 scenarios x 3 routes (events, tasks, overview) x 3 widths x 2 themes, 54 loads.
  - On every load `scrollWidth <= clientWidth`, and "Ended" is shown.
  - **It fails at 320 px** (P1-R2 below).
- **Clustered stops are tappable and each seeks correctly: FAIL** (P1-R1 below).
  - Single stops pass. Each one hits itself and seeks correctly, by mouse at 1440 and 768 and by touch at 390.
  - Drawn stops are now at least 25.4 px apart (minimum gap 25.4 synthetic at 1440, 31.5 at 768, 41.7 at 390). Every cluster opens its list.
  - But every list item computes `pointer-events: none`. Mouse clicks and touch taps land on whatever is underneath (APP-OVERVIEW, MAIN, H2, the caption), and the cursor does not move. This holds for fleet #65 to #69 at every width and for synthetic #56 to #61 and #72 to #75 at 768 and 390.
- Other checks:
  - The shortcuts popover sits below the strip (top 157, strip bottom 121, no overlap).
  - `#/usage` at 1280x800 has no vertical scroll (scrollHeight 800, clientHeight 800).
  - The dark band edge is rgb(105,115,126) on the bar's rgb(26,30,35), about 3.5:1.
  - Focus: Tab x40 then Shift+Tab x40 on tasks and events at 1440 and 390 never left a focused element entirely under the masthead (partial overlap only, on the tall tasks table).
  - Screenshots at 1440 light, 1440 dark and 390 match handoff items 4, 5, 8, 9, 10, 11 and 13.

### Round-0 findings
| Finding | Status | Evidence |
|---|---|---|
| P1-1 `?scenario=` stripped | RESOLVED | `ScenarioHashLocation` (app.config.ts:10-21) prefixes pathname and search for push, replace and hrefs, and DeckState reads PlatformLocation.search. Proven by the app.spec:56 MOCK_PLATFORM_LOCATION_CONFIG start URL plus the rail href, and by Chrome (load, navigation, reload). |
| P1-2 select changes context | RESOLVED | The form has a submit button and `change` only sets `choice` (app.html:8-16, app.ts:74-79). app.spec:36 shows change does not navigate and Load does. Chrome ArrowDown confirms. |
| P2-1 stale `?at=` after Back | RESOLVED | NavigationEnd handling at app.state.ts:72-82: imperative navigations seek; popstate and hashchange rewrite the URL. The loop ends because writeAt is a no-op when equal. app.spec:104 uses `initialNavigation()` and `location.back()`; Chrome confirms. |
| P2-2 overlapping stops | PARTIAL | `clusterStops` is pure, width-aware and specced (spec:498), and drawn stops no longer overlap. But the cluster lists that replaced the overlap cannot be operated by pointer or touch (P1-R1). The spec clicks with `.click()`, which skips hit-testing. |
| P2-3 seek cost per drag frame | UNRESOLVED, queued to DCK-017 | Accepted as queued. |
| P3-1 generation-guard spec | UNRESOLVED, queued | Accepted as P3. |
| P3-2 390 px bar rows | RESOLVED at 390 | Rows are transport/position/Keys, then the strip, then caption/time/speed (rendered). At 320 see P1-R2. |
| P3-3 focus under the sticky header | RESOLVED (minimum) | `scroll-margin-block-start` on main; measured 0 fully obscured. |
| P3-4 valuetext during play, OWN_KEYS opt-out | UNRESOLVED, queued | Accepted as P3. |
| P3-5 handoff accuracy | RESOLVED | Corrected at handoff:178. A new inaccuracy is P3-7. |
| Ruling 3 (#72 stall onset) | Queued as ruled | Unchanged. The #72 stop still shows. |

### Critique-driven items: regressions and new defects
- **Sticky masthead:**
  - Correct at 1440, 768 and 390: top 0, height 153 / 179 / 181 px.
  - The rail is fixed under the measured height, so main does not jump, and position writes use `scroll: 'manual'` (a real Angular 22 option).
  - New issue at short viewports: P2-R4.
- **Route-strip clustering, caption and `[` `]`:**
  - Geometry, termini, hollow and filled stops and the caption are correct, and the spec asserts them.
  - Defects: cluster items are not pointer-reachable (P1-R1), and `[`/`]` are single punctuation-key shortcuts that cannot be turned off (P1-R3).
- **End state:** correct. "Ended" is visible, the toggle reads "Replay from start" and stays enabled, and toggle or Space seeks to 0 and plays (spec and render).
- **390 px bar:** correct at 390. It overflows at 320 (P1-R2).
- **Dark band edge:** correct (about 3.5:1 against the bar).
- **Rail counts:**
  - Correct. Tasks and Inbox use the warning tone with a CSS diamond and hide at 0.
  - Fleet is in secondary ink, Events has no count, and the units are visible.
  - The current-plate count inherits panel ink.
- **Home removed:** this is a deliberate deviation from acceptance 6a ("Home resets"). See ruling R-a.

### New findings (round 1)

#### P1
- **P1-R1: cluster list items cannot be clicked or tapped, and the tap falls through to the page.**
  - Where: route-strip.ts:95 (`.stops { pointer-events: none }`) and :110-112 (`.list` never resets it). The popover is a DOM descendant of `.stops`, and the top layer does not change inheritance.
  - Impact: on the default fleet run, the #65 to #69 incidents (lease expiries and the controller stall) cannot be chosen by mouse or touch at any width. A tap activates whatever lies beneath. Keyboard still works.
  - Fix: `.list { pointer-events: auto; }`. Add a browser beat that is actually RUN (real mouse at 1440 and a touch tap at 390 on each cluster item, asserting the cursor and that the list closes). Specs using `.click()` cannot prove hit-testing.
- **P1-R2: the shell overflows horizontally at 320 CSS px (WCAG 1.4.10 Reflow, AA).**
  - Where: replay-controls.ts:88-95. The narrow grid's fixed columns (transport, time, speed, Keys, gaps and padding) sum past 320.
  - Impact: on every route at 320 px, scrollWidth is 345. The speed group, the Keys button and the `#148` terminus reach 345 px, with or without mobile emulation. The tasks table's own overflow is inside its scroll region, which is exempt.
  - Fix: below about 360 px, add a fourth row (caption full width, then time and speed). Add a browser beat at 320x568 on every route: `scrollWidth <= clientWidth`.
- **P1-R3: `[` and `]` are single punctuation-key shortcuts with no off switch (WCAG 2.1.4 Character Key Shortcuts, Level A).**
  - Where: replay-controls.ts:163. They are active document-wide outside fields, with no turn-off, remap or focus-only mode.
  - Practical risk is low (speech-input misfires), but it is a verified Level A failure.
  - Fix, either of:
    - an "Single-key shortcuts: on/off" switch in the shortcuts popover (which also covers Space, if one counts it);
    - accept `[`/`]` only while focus is inside the replay region (the "active only on focus" exception).
  - Spec: the shortcut does nothing when turned off, or when focus is outside the region.

#### P2
- **P2-R4: at short viewports the sticky masthead fills, or exceeds, the screen.**
  - Where: app.css:9, together with the narrow rules at :54-67.
  - At 320x256 (1280x1024 at 400% zoom) the closed masthead is 240 of 276 px, leaving about 36 px of content.
  - With the menu open it is 531 px. The lower rail links and the bar sit below the fold and cannot be reached until the end of the document pushes the sticky box up.
  - Fix: drop stickiness under a height threshold (for example `@media (max-height: 30rem) { .masthead { position: static } }`, checking the fixed rail at 768 px and wider), or cap the open disclosure with its own scroll.
  - Browser beat at 320x256, closed and open.
- P2-3 is carried (queued to DCK-017).

#### P3
- P3-7: the build warns that app.css is 132 bytes over the 4 kB component-style budget (it was 3.8 kB at b0ad784). Trim it, or move rail and masthead rules into their own component. Correct handoff line 220.
- P3-8: record the Home removal (R-a) and round-0 ruling 1 (slider seeks are not echoed) in NOW.md Decisions, and update trace row 134.
- P3-1 and P3-4 are carried.

### Rulings
- **R-a, removing the global Home shortcut: ACCEPT as an approved acceptance change.**
  - Home is the page's own scroll key, and the reset function remains (the Reset button, and Home on the focused slider).
  - The brief's bullet 6a literally says "Home resets", so this needs a NOW.md decision and a trace update (P3-8). It is not a defect.
- **R-b, diff budget 1,457 vs 850 (1.71x; 585 spec, 872 source): ACCEPT, not creep.**
  - The overrun is reported (handoff line 4).
  - Every rework line maps to a review finding or a critique A item: scenario location, Load form, `?at=` history, carriage overflow, clustering, caption, termini, `[` `]`, masthead, end state, 390 layout, dark edge, popover, rail counts. Nothing from out_of_scope was built and there is no speculative abstraction.
  - The round-2 fixes are about 20-40 lines, which lands near 1,500 (1.76x), under the coordinator's 1,700 stop. Report it again. No cuts are required.

### Impeccable audit, re-scored (shell, bar and strip; rendered at 320, 390, 768 and 1440 in light and dark)
| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | P1-2 is fixed, and Load, the labels, the end state, focus with `preventScroll` and scroll margins are good. Two verified SC failures are each a cheap fix: 2.1.4 (P1-R3) and 1.4.10 at 320 (P1-R2). Cluster items are keyboard-only (P1-R1). |
| 2 | Performance | 3 | Unchanged: about 33 ms per drag seek (P2-3, queued). The cursor transitions `left` on one 4 px element (acceptable). app.css is over its warning budget (P3-7). |
| 3 | Theming | 4 | Tokens only. The dark band edge is fixed (3.5:1), and passed stops are readable on the run in both themes. |
| 4 | Responsive | 2 | No overflow at 390, 768 or 1440 at the end of the replay. But touch on cluster items is broken (P1-R1), the bar overflows at 320 (P1-R2), and the sticky masthead swamps short viewports (P2-R4). |
| 5 | Implementation integrity | 4 | Detector `[]`. The signature route (termini, passed and hollow stops, clusters, caption) now reads as the transit world, not a media scrubber. |
| Total | | 16/20 | Good, at the gate's score floor. The gate also needs no P1, and it fails on P1-R1, P1-R2 and P1-R3. |

Audit severities: P0 0, P1 3 (R1, R2, R3), P2 2 (R4, carried P2-3), P3 4 (P3-1, P3-4, P3-7, P3-8).

### Verdict (round 1): REWORK (narrow)
All three round-0 blockers (P1-1, P1-2, P2-1) are resolved, with specs and a real-browser proof. Overflow at the last event is gone at 390, 768 and 1440 in both themes. The critique items landed without regressions at those widths. Three small P1s remain:
- cluster items cannot be tapped (a one-line CSS fix);
- 320 px reflow (one extra grid row under about 360 px);
- an off switch or focus scope for `[`/`]`.

Required for round 2:
- P1-R1, P1-R2 and P1-R3 with specs where jsdom can prove them;
- the browser beats for R1, R2 and R4 actually RUN and recorded, not left NOT-RUN;
- P2-R4 (strongly recommended, the same CSS pass);
- P3-7 and P3-8 (trivial).

Re-review scope: route-strip.ts, replay-controls.ts, app.css and the new specs and beats.

## Impeccable critique, Assessment A, round 2 (orchestrator-commissioned)

Score 29/40, up from 26. The gate fails on one P1, and heuristic 5 is at 2. The previous P1s (overflow, ?scenario, select) and the provenance P2 are resolved. The route strip now reads as the transit signature move.
- P1 (same as P1-R1): cluster list rows inherit pointer-events: none. Taps fall through; at 390 px on Inbox, a tap on #65 hits the 2x speed button.
- P2: incident severity is shown by colour only (WCAG 1.4.1). Warning and error differ by 1.03:1 in luminance. Put a severity mark (diamond for warning, square for error) inside the stop, the caption and the rows, and name the severity in the label and caption.
- P3:
  - The caption's passed state reads as current. Use "Last stop #69 · ... · since +x" and "Next stop ...".
  - Jumps announce only the position, not the incident.
  - The masthead takes 30% of the height at 800x600 because the band wraps.
  - The narrow menu has no Esc, no current-view label and no alert indicator.
  - A pending select choice is shown unloaded.
  - Load carries ?at= across scenarios, but sequences don't map between them.
  - A grouped stop shows as passed after its first event.
  - "Keys" shows on touch screens.
