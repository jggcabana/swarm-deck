# DCK-007 review

- Base: a62f07b569cb39b15977c8fb8488eddfdbf1dbcb
- Head: 9d7aa618951848291c7faf10ebed3e428592d622
- main tip: a62f07b569cb39b15977c8fb8488eddfdbf1dbcb (equals base)
- git merge-tree --write-tree main HEAD: clean (tree ce812aeb81afcea5d3bb14366a4fb9a1023a424e)

## Changed lines at head
6 files, 349 insertions, 0 deletions (expected_diff 400, within budget). Matches the handoff.

## write_paths check
All 6 paths (3 scripts, .claude/settings.json, ci.yml, handoff) are in write_paths. No renames or deletes. check-scope.ps1 -Brief DCK-007.md -Base <base>: "scope: PASS (6 paths)". Nothing in out_of_scope was built.

## Byte-identity (sha256 prefix, swarm-relay a79551e vs HEAD)
- scripts/check-scope.ps1 e6a574d2d5ce2fe1 identical
- scripts/scope-hook.ps1 d02c49cfcbd58699 identical
- scripts/tests/Test-CheckScope.ps1 a37c143fbf7aa427 identical

## Config diffs
- .claude/settings.json: only adds a "hooks" key (PreToolUse, Edit|Write|MultiEdit|NotebookEdit, pwsh scope-hook). Permissions untouched.
- ci.yml: only adds the "Verify scope checker" step, shell pwsh, running ./scripts/tests/Test-CheckScope.ps1.

## Verification re-run
- Test-CheckScope.ps1: PASS (38 cases, 0 failures)
- check-scope.ps1 on the brief: PASS
- sync-skills.ps1 -Check: PASS
- git diff --check: PASS
- Hosted CI: NOT-RUN (not pushed)

## Trace
Each acceptance bullet maps to a diff element. Nothing new beyond the bullets.

## Findings
- P3: The handoff says "See the commit's gate run; recorded in NOW.md" for verification instead of listing results. Informational.
- P3: Inherited REL-019 P3s (narrow YAML list parsing, retained temp repos, NUL and lowercase-drive test gaps). Fix upstream in swarm-relay, then re-port. The handoff already records this.
- No P0, P1 or P2.

## Verdict: accept
Verbatim port confirmed by hash, scope clean, config changes minimal, tests pass.
