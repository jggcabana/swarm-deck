# DCK-005 review

Reviewer: independent. Verdict: **accept**

- Base: 37cf69613ce5bb1806cfe6e31f6248ac5f72bafc
- Head: fc82146293b9e5c130529a09ae7994987c8933f8
- main tip: eec912efa675a271af9370e455d55a788b16219a (merge-base with head is 37cf696)
- `git merge-tree --write-tree main HEAD`: exit 0, clean (tree b03461162e731c92384257031d10dcc23b0a21aa).

## Changed lines at head
4 files, 199 insertions, 5 deletions: README.md (M), src/index.html (M), scripts/smoke.ps1 (A), docs/handoffs/DCK-005.md (A). No renames or deletes. All four are in write_paths. check-scope.ps1: PASS (4 paths). Nothing touches angular.json, public/**, src/app/**, reducers or docs/contracts. Size is about 199 against expected_diff 150, which is 1.33x and under the 1.5x threshold.

## Verification (re-run by reviewer)
| Leg | Result |
| --- | --- |
| npm test -- --watch=false | PASS (6 files, 140 tests) |
| npx ng build | PASS (172.84 kB initial) |
| pwsh smoke.ps1, run 1 | PASS (page, 4 assets, 105 events) |
| pwsh smoke.ps1, run 2 | PASS (same); the port-file race did not recur |
| check-scope.ps1 | PASS (4 paths) |
| sync-skills.ps1 -Check | PASS |
| git diff --check 37cf696 HEAD | PASS |
| Browser render | NOT-RUN (the smoke is HTTP only, as the README states) |

After the smoke runs, no smoke server was left running. The only node processes were unrelated (an `npm ci` and two other tools' runtimes). No swarm-deck-smoke temp dirs remain.

## Checks requested
- Label and source on every view: src/app/app.html:3 holds the shared `SIMULATION / REPLAY` header. The source label sits in the shell's replay controls, per app.spec.ts:17-18. This was not changed in this diff. The index.html title adds the label too. OK.
- README documents local run and static build/smoke, and states "Public GitHub Pages is not published." OK.
- No Pages configuration: there is no workflow, angular.json or public change. The `<base href="/">` is unchanged, and the README makes no deployment claim. OK. The brief allowed documenting a base-href path for a later Pages deploy; that was not done, which is fine.
- smoke.ps1 is loopback only: the server binds 127.0.0.1 on an ephemeral port. The script rejects non-local asset URIs. `finally` kills and waits on the server and removes the scratch dir. It has path-traversal protection. OK.
- No reducer or feature-view changes: confirmed.

## Trace
Each acceptance bullet maps to the smoke, the existing shell tests, the README, or the absence of Pages config. No new tests, routes, flags or types were added, and none are needed.

## Findings
- P3: scripts/smoke.ps1 checks for the `SIMULATION / REPLAY` text in the raw HTML. That text comes from the index.html `<title>`, not from the Angular-rendered header, so the check cannot confirm the per-view label. The README discloses it as an HTTP smoke, so this is acceptable.
- P3: The handoff header still says STATUS: PARTIAL and its head hash is stale (37cf696, "uncommitted"). Cosmetic. The orchestrator can update it.
- P3: The smoke's `Remove-Item` calls in `finally` are not wrapped in try/catch. A locked file could mask the original error. Low risk, since the child is killed first.

No P1 or P2 findings. No creep.

## Verdict: accept
All gates pass, scope is clean, there is no out_of_scope work, and the race fix holds across two runs.
