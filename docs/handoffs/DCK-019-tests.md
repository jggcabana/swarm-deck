# DCK-019 tests handoff

Status: DONE for T-019A. No push.

- Worktree: `C:/src/.worktrees/swarm-deck-dck-019-tests`.
- Branch: `fix/dck-019-tests`; base: `cf4d87786fc4cbb23c2afa9def8ce0ddb92736c4`.
- Commit: `fix(DCK-019): model inert attribute reflection in inspector specs` (contains this handoff; final SHA reported in task result).

## First run

`npm test -- --watch=false`: FAIL, exit 1.

- Test files: 1 failed, 34 passed (35 total).
- Tests: 1 failed, 425 passed (426 total).
- Every failing spec: `src/app/shared/ui/inspector.spec.ts` → `Inspector` → `stays a side panel without a breakpoint or above it`.
- Failure: expected the background paragraph's `inert` property to equal `false`; received `undefined`.

## Cause and fix

**Kind: spec updated — missing DOM API in the test environment.**

The accepted desktop behavior leaves background elements untouched. Browsers expose `HTMLElement.inert` as a boolean reflecting the inert attribute, with false as the default. This jsdom environment does not implement the property. The modal-sheet spec previously happened to pass because production code assigned an own property, which jsdom retained as an expando; the desktop spec exposed the missing untouched default. This was neither a stale product-behavior expectation nor a production Inspector regression.

Added a suite-scoped fallback descriptor only when the native property is absent. Its getter/setter reflect the inert attribute, and afterAll removes the descriptor. Existing true, false, restoration and focus assertions remain unchanged. Added an explicit assertion that the desktop background has no inert attribute. No production code, fixture, dependency or contract changed.

## Final verification

| Command | Exit | Result |
|---|---:|---|
| `npm test -- --watch=false` | 0 | PASS: 35 test files passed; 426 tests passed (426). |
| `npx ng build` | 0 | PASS, no warnings or style-budget warnings. Initial bundle 436.89 kB raw / 115.27 kB estimated transfer. |
| `git diff --check` | 0 | PASS before commit. |

The passing suite includes DCK-019's Overview lines/summary, leaseStall and cause-first attention, inspector field lists, humanised events, replay addresses, seekToSequence, shared/frozen timeline, bullets and URL-seeking cases. No assertions were removed, skipped or relaxed to conceal a product regression.

Unverified: real-browser inert focus blocking, visual/accessibility verdict, smoke, hosted CI. The test fallback models boolean-attribute reflection, not browser focus/pointer suppression. No node_modules operations or changes outside the authorized paths; no push.
