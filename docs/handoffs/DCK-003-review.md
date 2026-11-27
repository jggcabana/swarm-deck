# DCK-003 independent review

Verdict: **Accept**

- Base: c17a0e2e4bd8ed94d34f1a2783518d3601a4b0a5 (main tip, unchanged)
- Head: e5ea16b3822b77950f5db7aa8bac4c31c4d5d4eb (feat/dck-003-views, one commit)
- `git merge-tree --write-tree main HEAD`: PASS, clean, tree 5af0caf8491fe48de03ac74164a1445a25285903.
- Changed lines at head match the handoff (15 files, +420/-11). Untracked `.claude/launch.json` is not in the diff.

## write_paths
All paths are inside the brief's write_paths except three, which NOW.md pre-approves (decisions 2026-11-27: `src/app/features/replay/**` for the two P3s, plus header wiring):
- src/app/features/replay/replay-controls.ts (header styling)
- src/app/features/replay/replay-source.ts (clone removal, NaN guard)
- src/app/features/replay/replay-source.spec.ts
No renames or deletes. PASS (with the recorded scope extension).

## Verification (re-run by reviewer)
| Leg | Result |
| --- | --- |
| npm test -- --watch=false | PASS, 5 files, 131 tests |
| npx ng build | PASS, initial 167.16 kB, no warnings |
| pwsh ./scripts/sync-skills.ps1 -Check | PASS, "Skill copies match." |
| git diff --check main...HEAD | PASS |
| git diff --name-only main...HEAD | PASS (list above) |
| git merge-tree --write-tree main HEAD | PASS |
| gitleaks git (all, 9 commits) | PASS, no leaks |
| Browser focus, narrow width, reduced-motion | NOT-RUN (orchestrator does separately). Code inspection only. |

## Acceptance review
- KPIs, topology, communications and task views exist, all fed by `selectViews` (src/app/shared/ui/view-selectors.ts), which uses `fleetKpis`, `machineStatus` and `agentStatus` with a replay-time clock. The overview has no hard-coded totals (overview.ts:9-17). A spec compares KPIs to `fleetKpis`, per the handoff.
- Communications: machine and agent selects (agent list narrows with machine) and a pause toggle with `aria-pressed`. Scroll position is preserved while paused (communications.ts:41-52).
- Tasks: owner, attempt, lease id, expiry and current/historical status. Fence shows "unavailable" (tasks.ts:6,23).
- Keyboard and a11y: native buttons, selects and links, `:focus-visible` outlines, skip link, focusable scroll regions. Status is text plus color. Reduced-motion rule is in panels.css:31. Narrow collapse at 760px (app.css). Nav lists only implemented views.
- The SIMULATION / REPLAY label is in the root header (app.html:3). Prominence needs the browser check.
- NOW.md items: header wiring DONE (app.html:4-5, app.ts); deep clone removed DONE (replay-source.ts:29, safe because the reducer clones per step at reducer.ts:48 and snapshot/subscriber clones stay); NaN guard DONE (replay-source.ts:97-99, also clamps negatives).

## Fence decision
Acceptable. A numeric fence is not in the frozen event payloads and projection, and inventing one would misstate authority. Showing lease id and attempt, plus an explicit "unavailable" fence, is honest. task-lease-v0.1.md:52 defines the fencing token as the task-local attempt count, so the attempt ordinal is the same number. A later task could label it only once the event contract carries it.

## Findings
- P3 tasks.ts:6,23 and view-selectors.ts:18: `fence: null` is hard-wired in the selector, so it cannot light up when the field appears. Add the field to the projection when the contract does.
- P3 view-selectors.ts:7: freshness thresholds (30s, 15s, 60s) are literals in the view layer. The handoff records them as heuristics. Move them to a shared constant when more views need them.
- P3 communications.ts:6-9: `$any($event.target)` loses type safety. Cosmetic.
- P3 panels.css / app.css: `:focus-visible` is declared twice and `.skip` uses a -10000px offset. Functional, only untidy.
- P3 view-selectors.ts: `selectViews` rebuilds every view on each replay step (filters of all agents/attempts per machine/task). It is fine at scenario scale, so watch it on larger runs.
- No P1 or P2 findings.
