# DCK-019 review: Impeccable gate fixes

Reviewer: independent (I did not write this assignment). This is a read-only review. The only file I wrote is this one.

## Hashes and merge check

- Base: `b293cfc36bedf2bd808dd6b1868f0e51c66de99a` (it is also the current `main` tip)
- Head: `159f765d6c017f929ab2291d9686ffa9b8693755` (`feat/dck-019-gate-fixes`; 8 commits, `4e0e119` to `159f765`)
- `git merge-tree --write-tree main 159f765` exits 0 with tree `8641ca5207d7b61657860a207acc16c965d4abca`. There are no conflicts, and the merge is a fast-forward because main is the base.

## Scope

- `pwsh ./scripts/check-scope.ps1 -Brief docs/assignments/DCK-019.md -Base b293cfc` reports `scope: PASS (49 paths)`, exit 0.
- `git diff --name-status -M` shows 45 M, 3 A (`docs/handoffs/DCK-019.md`, `src/app/shared/ui/event-words.ts`, `src/app/shared/ui/replay-address.ts`) and 1 D (`src/app/shared/ui/panels.css`). There are no renames. Every path is under `src/app/**`, `src/index.html`, `src/styles.css`, `DESIGN.md` or `docs/handoffs/DCK-019.md`, so all are within write_paths.
- out_of_scope holds:
  - no docs/contracts or public/demo edits;
  - no reducer copy-on-write rewrite or benchmark (reducer.ts is untouched);
  - no view shortcuts, saved presets or Usage chart redesign beyond F10/F14;
  - no new dependencies (package.json is untouched), hooks or Live Mode.
- Diff size: +951 / -309, or 1,260 changed lines against expected_diff 1800 (0.70x). The handoff's 1,171 is measured to 626a5ee; adding the 89-line handoff file gives the same total.
- Creep: I found no unrequested routes, views, flags or features. ReplayAddress, Inspector.sheetBelow, scenarioParam, inspectorFields, eventWord and the prefixed shortId rule each map to a finding (F12, F9, F8, F4, F4, F4). tasks.css:3 duplicates a global rule (P3 below), which is redundancy rather than creep.
- Changed lines at head match the handoff's file table. I checked them file by file with `git diff b293cfc..159f765`.

## Verification (re-run by me)

| Command | Result |
|---|---|
| `npx ng build` | PASS, exit 0, no budget warnings (initial total 434.79 kB). |
| `git diff --check b293cfc..159f765` | PASS, exit 0. |
| `pwsh ./scripts/check-scope.ps1 ...` | PASS, exit 0. |
| `git merge-tree --write-tree main 159f765` | PASS, clean. |
| `npm test -- --watch=false` | NOT-RUN, by owner instruction (the owner runs it at the end). I reasoned through the specs instead; see "Specs" below. |
| `pwsh ./scripts/smoke.ps1` | NOT-RUN, by owner instruction. |
| `impeccable detect --json src/` | NOT-RUN by me: it is not on my allowed command list for this review. The implementer reports 0 primary findings. |
| Impeccable critique and audit gates (ADR 0002, acceptance bullet 2) | NOT-RUN. No gate report is in the worktree. This acceptance bullet stays open until the commander's gate pass. |

Read-only data probes (node over public/demo/*.json, not tests):
- In all three runs, sequence == index + 1, with no duplicate sequences or event IDs.
- fleet den-controller: lastProgress is #13 (11:15:41.62Z), the last heartbeat is #33 (11:15:45.76Z), and its leases expire at #64, #66 and #68, all in one timestamp batch.
- scenario.json has no boardRef on any task.

## Findings

### P1

1. **src/app/features/tasks/tasks.spec.ts:76-77 will fail.**
   - The spec expects the Task inspector dt list `['Task ID', 'Board item', 'Status', 'Summary', 'Progress', 'Lease holder', 'Fence']` for pan-303 at #105.
   - `fields()` (tasks.ts:53) only adds "Board item" when `work.boardRef` is truthy, and no task in public/demo/scenario.json has a boardRef. The real list is therefore `['Task ID', 'Status', 'Summary', 'Progress', 'Lease holder', 'Fence']`.
   - Fix: remove 'Board item' from the expected list. If the inspector should match the table cell, which prints "unknown" (tasks.html:26), render "Board item: unknown" instead and keep the spec. The first option is the smaller change.

### P2

None.

### P3

2. **F11: the sequence-to-cursor mapping is still split.**
   - route-strip.ts:229 (`this.move(incident.sequence)`) and replay-controls.ts:168 (`this.source().seek(target)`, where target is an incident sequence) still pass a sequence as a cursor.
   - The brief did not list these callers, and on the shipped runs sequence equals cursor, so the behaviour is the same today. It is still a second mapping.
   - Fix: call `source.seekToSequence(...)` in both places. `move()` keeps its `cursor !== source.cursor()` guard for drags.
3. **seekToSequence takes the first event with the sequence (replay-source.ts:115).**
   - Exact duplicates are correct, because the first copy is the accepted one.
   - A copy that arrives early and is rejected (gap case [1, 3, 2, 3]) maps to the rejected copy. That lands one event before the accepted #3 was applied.
   - Fix: map to the cursor where the event was accepted. For example, record `acceptedAt.set(event.sequence, next.cursor)` in `fold()` when it pushes to the timeline, and fall back to a one-off full fold for sequences not reached yet. Add a spec with a synthetic gap.
4. **F2: why the lease stall clears at #64.**
   - At #64 the item disappears because den-controller crosses the 15 s progress threshold (#13 to #64 is 16.8 s) and becomes 'stalled'. leaseStall excludes 'stalled' (overview-selectors.ts:73). The leases have not all expired: 2 are still held at #64, and 1 until #68.
   - The 'stall' item is then dropped, because no full-run stall incident exists (overview-selectors.ts:117-123). Cursors #64 to #68 therefore show no item for a controller that still holds leases.
   - This is mid-batch and transient, and the brief's own wording expects the item to clear at #64.
   - Fix: correct the spec comment at overview-selectors.spec.ts:45. Consider keeping leaseStall when the controller is 'stalled' but no 'stall' item survives the incident filter.
5. **D4: onset at the frontier (overview-selectors.ts:116).**
   - At cursor 14 the item reads "since #14"; from cursor 15 on it reads "since #15".
   - Fix (in scope): have the Overview tell selectAttention whether the cursor sits inside an unfinished timestamp batch, for example `scenario.events[cursor]?.timestamp === scenario.events[cursor - 1]?.timestamp`, and hide settled kinds without an onset while that batch is open. That needs no new incident kind and no route-strip stop. Acceptable as a follow-up; see the D4 ruling.
6. **F15: drag coalescing (route-strip.ts:214-221).**
   - There is no pointercancel or lostpointercapture handler, so a frame scheduled before a cancel still seeks to the last move. That move was a real user position, so the effect is benign.
   - press() clears `pending` but leaves the scheduled frame, which then does nothing.
   - No spec covers the coalescing.
   - Fix: on pointercancel and lostpointercapture, call `cancelAnimationFrame(frame)`, then set `frame` and `pending` to null. Add a spec that stubs requestAnimationFrame and asserts one seek for several moves.
7. **F15: shared event objects (replay-source.ts:404).**
   - The shared timeline's event objects now live for the whole session. A consumer that mutates an event (read-only only by convention) used to be reset by the next checkpoint clone; now the change persists.
   - Consumers cannot see events past the cursor: `slice(0, length)` hands each projection a fresh array, and the spec pins this.
   - Fix: Object.freeze the pushed clone, or deep-freeze it in dev mode.
8. **overview.html:16: grouped sentence split.** The grouped sentence is cut at the first " (", so a failure reason that contains " (" truncates it. Fix: give the grouped item a `lead` field, for example "3 tasks failed: usage window exhausted", and render that.
9. **fleet.ts:38,41: unsanitised heading ids.** The h3 id and aria-labelledby use the raw machine.id. An ID with whitespace breaks the IDREF. Fix: use `'machine-' + encodeURIComponent(machine.id)`, or the index.
10. **tasks.html:4: Approvals switch.** The switch is hidden when the run has no approvals, even if query().approvals is already true (from a URL or an earlier state). That leaves an active filter with no control. Fix: `@if (hasApprovals() || query().approvals)`.
11. **tasks.css:3: duplicate rule.** `p { text-wrap: pretty; }` duplicates the global `p, li, dd` rule in styles.css. Remove it.
12. **F8: URL order not verified (app.state.ts:89-97).** keepScenario() replaces the URL in the DeckState constructor. If the router's initial navigation commits afterwards, setBrowserUrl may write scenario= back into the hash from its URL tree. It would then appear in both search and hash. This is cosmetic, causes no loop and adds no history entries. The new app.spec covers the TestBed order only. Verify at the owner's smoke run with a cold load of /#/overview?scenario=recovery&at=50.

## Focus-area conclusions

- **F1:** correct. selectLines draws every non-sub-agent, summarizeLines counts the same list, the empty state is the @empty of that list, and the copy reads "n of m agents running".
- **F2/F3:**
  - Ranking (exhausted and offline at 2, above failed at 3) keeps the same tones as before.
  - Grouping is keyed by poisoned flag and reason, and the specs pin it.
  - leaseStall is added to SETTLED, so its onsets are set and deleted only at batch end. That is the DCK-012 rule applied to the timeline it sees, and it does not change the onset handling for stall or offline (the kindOf refactor is equivalent to the old startsWith checks). The one gap is at the frontier (P3 #5).
- **F11:** all five named page adapters and the attention Show action use seekToSequence. Two non-listed callers remain (P3 #2), and the mapping for rejected events needs work (P3 #3).
- **F15:**
  - projection() slices a fresh array, so no consumer can mutate the shared array or see past `length`.
  - Checkpoints structuredClone {cursor, state, length} and no longer hold the timeline. seek() clones the checkpoint and folds forward without pushing, because `timeline.length !== length`. Reset keeps the timeline, which is valid for a fixed scenario.
  - DestroyRef cancels the rAF. pointercancel is not handled (P3 #6).
- **F9:**
  - close() removes inert before it focuses the opener, so focus return works.
  - The DestroyRef callback restores inert on destroy, which covers a route change.
  - A media-query change toggles the mode. Only the elements this inspector marked are restored, so other inert owners are respected.
  - Heading focus, Escape and Close are kept.
- **F8:** keepScenario makes one replaceState, so it creates no loop and no history spam. A typed hash seeks because the popstate carries no restoredState. The router then stamps that entry through setBrowserUrl -> replaceState with its state, so a later Back or Forward to it still never rewinds. The initial entry is stamped the same way.

## Specs (reasoned, not run)

- **Expected to fail:** tasks.spec.ts "inspects dependencies, ...", because of the Board item label (P1 #1).
- **Expected to pass:**
  - overview-selectors.spec: fleet grouping; leaseStall at 13 / 15-63 / 64, which passes for the reason given in P3 #4; synthetic late heartbeat and grouping; the order test (no leaseStall, because the idle lease holder has no heartbeat or sub-agents); selectLines and selectRecent against the fleet #138-146 data.
  - overview.spec: recent rows #146 #145 #144 #141 #138, labels, worker lines on recovery #50.
  - replay-source.spec: seekToSequence, timeline and checkpoint lengths (fleet has no rejected events), caption copy.
  - fleet.spec: dt lists match the fixture (Worker state shown, because online != busy; no Reason or Active attempt); 11 buttons; offline tone.
  - inspector.spec: 1100 - 0.02 formats as 1099.98; inert round-trips even as a jsdom expando.
  - usage.spec: the seek spy still sees 10, because seekToSequence(10) calls this.seek(10).
  - inbox, events (mock renamed), machine-bullet, format, recorded, and app.spec rail units, agents copy and scroll-padding regex.
- **Plausible but not certain without a run:** the two new app.spec URL tests, which depend on MockPlatformLocation event order. historyGo(0) emits popstate with null state, and that path looks correct.

## Deviation rulings

- **D1 (caption does not scroll away): accept as a follow-up.** The caption sits inside the one sticky masthead. Moving it out restructures the shell and causes spec churn in three suites. The one-row transport cut the masthead to about 23% of the phone screen. The critique and audit gate pass decides whether the residual is P1. If it is, the follow-up must land before release.
- **D2 (inert instead of dialog): accept.** The brief allows both. Inert is restored correctly on close, destroy and media change.
- **D3 (heartbeat threshold is stallTimeoutMs): accept.** At heartbeatTimeoutMs the agent is already offline and raises its own item, so 15 s is the only threshold that adds signal.
- **D4 (onset at the frontier): accept for now, as P3 #5.** Only one mid-batch frame is affected, and the address is stable from the settled onset on. The in-scope fix in P3 #5 is preferred over a new incident kind.
- **D5 (one approvals line): accept.** "No approvals recorded." and "No pending approvals." are now mutually exclusive, which satisfies "keep one" without losing the resolved-only case.
- **D6 (global cause-over-effect ranking): accept.** It is simpler, deterministic and correct for every shipped run. Per-failure causal linking would be new inference.

## Verdict: accept with fixes

- **Required before merge:** P1 #1 (a one-line spec expectation fix).
- **After that:**
  - The owner's npm test and smoke run are needed. My spec reasoning does not replace them.
  - The Impeccable critique and audit gate pass (acceptance bullet 2) is still outstanding.
- **Optional:** the P3 items can land with the fix, or be queued as follow-ups with the D1 and D4 proposals.
- **Why not rework:**
  - Scope is clean, and the diff is at 0.70x of budget.
  - All 21 findings are addressed, with six reasoned deviations.
  - The focus areas (F1, F2/F3, F9, F11, F15, F8) are correct, apart from the P3 notes.
