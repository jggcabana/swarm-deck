# SwarmDeck

SwarmDeck is a live monitor of a running SwarmRelay; the replay is the static demo build for Pages. An Angular app derives every status, count and chart from the ordered event stream through a pure reducer. Deck is read-only.

Live shows only real enrolled devices; mocks, feeders and recorded runs exist only in replay. A simulated event on a live stream raises a boundary alert; it is never quietly relabelled as live work.

Start Relay with `pwsh ./demo/run-live.ps1` (relay only) in its checkout. Enroll a machine on the relay host and start Relay.Agent on it; see Relay `docs/demo/live.md`. Set `SWARM_RELAY_OPERATOR` in the Deck dev-server environment; the localhost proxy adds it server-side. Never put it in source, client configuration, logs or a bundle. Never serve Deck on the network: keep `ng serve` bound to localhost. Use `npx ng build -c demo` for the credential-free replay build.

Requires PowerShell 7 and the Node version pinned in `.nvmrc`. Run `npm ci`, `npm test` and `npx ng build`. Run `pwsh ./scripts/sync-skills.ps1 -Check` to verify the runner mirrors. Follow the active brief for project-specific verification.

## Event contract

`docs/contracts/` holds a read-only copy of the SwarmRelay v0.1 event and task-lease contract and its fixtures. Never edit those files here. Contract changes happen in SwarmRelay first, then the copy is refreshed in a dedicated assignment.

## Assignment boundaries

Read NOW.md and the assignment in docs/assignments before editing. Resolve the base ref to a commit, branch from the agreed base, and work only within declared write paths. Coordinate changes to shared contracts and schemas and ask when requirements conflict. Use an isolated worktree when multiple contributors need concurrent checkouts. Checkpoint each verified step as `wip(<ID>): <summary>` and document base/head, decisions and evidence in docs/handoffs. Never review or approve your own assignment. Obtain human approval for local merges, pushes, deployments and shared contract changes.

## Evidence

Run the verification commands declared in the brief. Record actual commands, exit codes and PASS, FAIL or NOT-RUN for each leg. Include a reason for FAIL or NOT-RUN. Use original fixtures and synthetic workloads. Avoid real production systems, proprietary data and unapproved external requests. Never perform destructive operations or access secrets.

## Git guardrails

Commit only as `85754149+jggcabana@users.noreply.github.com`. Never change `user.email`, `core.hooksPath` or `guardrail.email`. Never use `--no-verify`, force-push or rewrite pushed history. If an identity hook blocks a commit or push, stop and report it.

Gitleaks must run on every commit and push and fail closed. Never add inline scanner exceptions or edit `.gitleaksignore`, `.gitleaks.toml` or the guardrail workflows. Remove any flagged secret from the change and report it. Keep reports redacted.

Use Git and the authenticated GitHub CLI for GitHub. Never read, print or request the underlying credential. The `gh auth token` command is forbidden. Ask before pushing or making any GitHub write.
