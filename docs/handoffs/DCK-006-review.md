# DCK-006 review

- Base: 9017c90b1a424281f5be96be73bd0b88e14174c8 (main tip, merge-base)
- Head reviewed: f8b4c492294931be4e9554a3876166d8a4db72e2 (feat/dck-006-recorded-replay)
- git merge-tree --write-tree main HEAD: clean, tree c7d78cf825b135896d0399ab3fa57ea79e6e9da3.

## Scope
Brief (out_of_scope, expected_diff 250) read first. check-scope.ps1 -Base main: only OUT is docs/assignments/DCK-006.md (the orchestrator's amendment; expected). All other changed paths fall within write_paths (including the amendments). No docs/contracts edits, no deletes or renames. out_of_scope: no new views, no live connection (none built).
Diff size: about 5086 lines, of which about 4840 are verbatim recording JSON; hand-written source, spec, script and README is about 196 added lines, under 250. No overrun.

## Recordings (checked against SwarmRelay main 1110289 via git show, not the working tree)
- fleet.json: parsed events deep-equal main:demo/recordings/fleet/events.jsonl (148); sha256 of the git blob 43dd0a9b...ec17 equals provenance eventsSha256; commit ddc9d69 and REL-018 in metadata. PASS.
- recovery.json: events deep-equal main:demo/recordings/events.jsonl (97); sha256 c7a3853c...324d equals provenance; commit 326b354, REL-009. PASS.

## Validator change (validate-event.ts:121-132)
Narrow: only the commander-recipient ack branch changed. It accepts either both context fields absent (contract text, event-v0.1.md:92) or the exact pair commander/commander. Machine-recipient branch untouched. commander-ack.spec.ts covers accept for both forms and rejects half-context, worker ids and mixed pair. The drift against the contract is real (Relay emits the pair) and documented in the handoff; docs/contracts untouched. PASS.

## Spec independence
recorded.spec.ts pins literals (148/97 events, status tallies, 16 messages and acks, 3 expired attempt ids, rejectedResults counts, labels) rather than recomputing with reducer code. See P3-1, P3-2.

## Scenarios and labels
scenarios.ts: fleet default, unknown id falls back to fleet, spec-covered. Switcher is a nav with aria-label and real links with aria-current=page. Header still shows SIMULATION / REPLAY; label carries the Relay short commit and "simulated workers". PASS.

## Verification (re-run)
- npx ng test --watch=false: PASS, 10 files, 229/229.
- npx ng build: PASS.
- pwsh ./scripts/smoke.ps1: PASS (fleet 148, recovery 97, synthetic 105).
- git diff --check main...HEAD: PASS.
- sync-skills -Check: NOT-RUN (not requested).

## Findings
- P3-1 recorded.spec.ts (fleet test): the 148 "provenance" count is read from the scenario file's own metadata, so it is circular; the spec does not pin eventsSha256 or the Relay commit. Pin both as literals.
- P3-2 recorded.spec.ts: the spec does not compare against any source independent of the committed JSON; only the import script guards the sha. Byte equality was verified in this review.
- P3-3 app.ts:23: scenario read once from location.search at construction; fine for link navigation (full reload); only the default is app-spec covered.
- P3-4 handoff STATUS says awaiting review; update on merge. Reducer P3s remain deferred (no recording exercises them).
- No P1/P2 findings.

## Verdict
Accept. Recordings byte-equal Relay main and match provenance, validator change is minimal and specced, scope clean, gates green, merge-tree clean.
