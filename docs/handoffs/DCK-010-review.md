# DCK-010 review

- Base: b00b2ea58fc58b27ccfbdab9664f6c267cdbdebb (main tip, unchanged)
- Head reviewed: 941f6abdee1ceea68f5c3e893542efef03a10450 (feat/dck-010-tokens; 4 commits: 347418a, 7d40747, 313f36e, 941f6ab)
- git merge-tree --write-tree main HEAD: clean, tree 65d8c6ddca0e2cc32bcda15f69636a4a21bd418e.

## Scope and creep
Brief (out_of_scope, expected_diff 600) read before the diff.
- check-scope.ps1 -Brief docs/assignments/DCK-010.md -Base main: PASS (22 paths). Name-status: 20 adds in src/app/shared/ui plus the handoff; src/styles.css and src/index.html modified; no renames or deletes. All inside write_paths.
- out_of_scope: no shell, routing or view edits; no docs/contracts or src/app/core edits; no new dependencies, fonts, icon packages or network calls (the clipboard call is a local browser API); no DESIGN.md. Nothing built from out_of_scope.
- Changed lines match the handoff: 969 excluding the handoff (numstat total 1117 incl. the 148-line handoff; 526 source/CSS, 443 spec). Verified.
- Diff vs expected_diff: 969 / 600 = 1.62x, past the 1.5x line. It is reported in the handoff (Budget section), so it is not an unreported overrun.

## Verification (re-run by reviewer)
- npm test -- --watch=false: PASS (20 files, 293 tests).
- npx ng build: PASS, no budget warnings; styles bundle 3.48 kB.
- pwsh ./scripts/sync-skills.ps1 -Check: PASS (Skill copies match).
- git diff --check main: PASS.
- pwsh ./scripts/smoke.ps1: PASS (148 / 97 / 105 events).
- impeccable detect --json src/app/shared/ui src/styles.css: [] (zero findings).
- Contrast mutation claim: NOT-RUN by me (I do not edit code under review). By reading tokens.spec.ts:1-3 it uses readFileSync on src/styles.css, parses the :root block and the dark @media block, resolves var() aliases, and computes WCAG luminance with the correct sRGB formula. Any token change in styles.css feeds straight into the asserted ratios, so the handoff claim (state-warning changed to #C08A30 gives 2 failures) is credible. See ruling 3.
- Browser/visual render, hosted CI: NOT-RUN (no view mounts the primitives until DCK-011; nothing pushed).

## Acceptance to trace
| Acceptance | Evidence | Result |
|---|---|---|
| 1 Tokens, light default, dark under prefers-color-scheme, band near-black, sans/mono rule, themed focus/selection/scrollbar/caret, legacy aliases | styles.css:2-100; tokens.spec alias, font, themed-surface and band-luminance cases | PASS |
| 2 Contrast spec (ink, ink-2, 5 states at least 4.5 on ground and panel; band at least 4.5; focus at least 3) both themes | tokens.spec.ts:30-60 | PASS |
| 3 Seven primitives, each specced | seven specs present and green | PASS |
| 4 Formatters: replay time, short id, one null vocab, lease expiry | format.ts, data-text.ts and specs | PASS |
| 5 Existing specs unchanged, no route/view/selector change | 229 old specs pass; no path outside shared/ui, styles.css, index.html | PASS |

Reverse trace (new items with no bullet): --edge, --band-ink-2/-edge/-focus, --row/--rail/--band-height, --leading*, .num, .button/.button-quiet, h1-h3 rule, neutral tone, extra status words, describeStatus/bulletCode/meterBand/ICON_PATHS/UNKNOWN exports, slot-strip n/cap figure, meter 80% tick, ShortId copy-failure note, color-scheme/theme-color meta. All disclosed in the handoff. Judged below.

## Rulings on the specific questions
1. Diff budget: CONCUR the overrun is justified. The acceptance lists seven primitives, four formatters and a contrast spec, each with specs; 600 was an under-estimate (the DCK-009 review already flagged this brief as likely low). Spec lines are 443 against 526 source, normal. I found no wholly unrequested behaviour large enough to cut: the extras (prototype-key guard, copy-failure note, hours field, clamped aria-valuenow) are small and defensive. No cut required. Optional trim: unused band tokens (P3-1).
2. Handoff decisions:
   - --border aliased to the 3:1 --edge: ACCEPT. Legacy buttons use it as their only boundary (WCAG 1.4.11); heavier legacy table borders are cosmetic and temporary. Reversible.
   - Focus and selection in ink: ACCEPT. 13.9:1 or better, matches "colour carries state only", tested.
   - Added neutral tone: ACCEPT. Within "a state to a word, a tone and a shape mark"; avoids borrowing green or unknown for Idle/Queued/Cancelled/Superseded; distinct hollow-ring shape, so not colour-only. It is a sixth tone beyond the five world state colours but reuses --ink-2, so no new colour. DCK-011 onward must treat it as part of the vocabulary.
   - Output named closed: ACCEPT. The brief says "emits close"; close shadows a native event name, so the rename is a justified, disclosed deviation. No downstream brief (013, 014) pins the output name. Record it in NOW.md Decisions.
3. Contrast spec: it genuinely reads src/styles.css and would fail on regression of any of the 7 text tokens, band, focus, edge or selection in either theme. Gaps (P3-2): dark is built as light plus overrides, so a token omitted from the dark block silently falls back to light and the spec cannot flag incompleteness; spacing, radius, shadow and motion tokens (named in acceptance bullet 1) are not asserted to exist.

## Findings
P0: none. P1: none. P2: none.

- P3-1 (speculative tokens). src/styles.css:8-9,22,75-76: --band-ink-2, --band-edge, --band-focus have no consumer in this diff (tokens.spec reads two of them). Defensible as world tokens for the DCK-011 band. Fix: leave, or delete --band-edge (untested, unused) and re-add in DCK-011.
- P3-2 (spec gap). tokens.spec.ts:7: dark is built as light plus overrides, which hides missing dark tokens. Fix: assert every non-alias colour token in the light block is also declared in the dark block (or explicitly allowed), and that spacing, radius, shadow and duration tokens exist.
- P3-3 (small text). styles.css .data font-size 0.93em: inside a --text-xs (12 px) context this gives about 11.2 px, under the 12 px floor. Fix: drop the em reduction or use max(0.93em, 0.75rem).
- P3-4 (non-text contrast). meter.ts styles: .track background var(--hairline) (about 1.4:1, 1.3:1 in dark). Value is carried by the fill and text, so it passes in practice, but the empty track is nearly invisible. Fix: give the track a 1 px --edge outline.
- P3-5 (vocabulary). data-text.ts renders the literal unknown in two templates instead of the UNKNOWN constant exported by format.ts. Fix: bind to the constant.
- P3-6 (touch targets). .button min-block-size 2rem and 24 px slot stops meet WCAG 2.5.8 but not 44 px guidance; acceptable for a dense operator tool, note for the DCK-011 responsive pass.
- P3-7 (handoff). Says scope PASS with 21 paths; at head it is 22 (handoff included). Immaterial.

## Impeccable audit (code-level; tokens and primitives only, not rendered in a view)
| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 3 | Contrast spec covers text, edge, focus in both themes; themed focus-visible ring; accessible names on bullet, meter, icon, inspector, copy button; state never colour-only (distinct shapes plus word). Gap: not exercised in a real render; reduced motion zeroes duration tokens (acceptable, transitions are cosmetic). |
| 2 | Performance | 4 | Meter animates transform, not width; no will-change; styles bundle 3.48 kB, no budget warnings. |
| 3 | Theming | 4 | Full light and dark token set; no hard-coded colours in components (grep of shared/ui for hex and rgb: none). Minor spec gap P3-2. |
| 4 | Responsive | 3 | Logical properties, 24 px targets, inspector sheet shadow under 760 px; no 44 px targets (P3-6); not tested at viewports. |
| 5 | Implementation integrity | 3 | Detector []; Record-typed status map is a strong guard; three unused tokens and a literal unknown are minor drift (P3-1, P3-5). |
| Total | | 17/20 | Good (14-17); meets the brief gate (no P0/P1, at least 16/20). |

Craft-floor: no monospace-as-costume (mono only via .data, one var(--font-data) use, asserted); no glyph or emoji icons (authored SVG, one 1.5 px round stroke); no pulsing or looping animation; no gradient text, side-stripe borders or hard offset shadows (the slot line is a centred 2 px route line); overlay shadow has offset and blur; selection, caret, scrollbar, focus and tabular numerals themed. Text under 12 px only via P3-3. Detector: zero findings.

## Verdict: ACCEPT
Scope is clean, all verification legs and the detector pass, every acceptance bullet maps to a passing spec, out_of_scope is respected, and the 1.62x overrun is reported and justified. No P0-P2 findings. Merge as is; P3-2, P3-3 and P3-5 are cheap and may be folded into the first DCK-011 commit. Not covered: the orchestrator critique gate and a rendered visual check, which remain DCK-011 entry items.

## Orchestrator follow-up

- Fixed inline before the merge: the P3 for the `.data` size (it is now floored at `--text-xs`, 12 px), the P3 for the meter track (it now uses `--edge`, 3:1), and the P3 for the literal `unknown` in `data-text.ts` (it now uses the `UNKNOWN` constant). npm test 293/293, ng build and git diff --check all PASS.
- Deferred to DCK-017: the tokens.spec dark-block completeness check and the existence checks for the spacing, radius, shadow and motion tokens. The band tokens are consumed by the DCK-011 shell.
