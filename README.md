# SwarmDeck

SwarmDeck is a browser-only control plane for replaying synthetic or recorded
SwarmRelay events. The views derive status, counts and charts from an
ordered event stream through a pure reducer.

**What you are looking at.** An operator console replaying the fictional Pantry
fleet story. Every view is labelled **SIMULATION / REPLAY**: workers, work and
verification results are simulated. Overview brings problems to the front; Fleet
shows which controller holds each lease.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png">
  <img src="docs/screenshots/overview-light.png" alt="Overview at event 116: den-controller exhausted, PAN-107 failed, and a late result rejected.">
</picture>

Overview at event 116, just after den-controller exhausts its usage window.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/fleet-dark.png">
  <img src="docs/screenshots/fleet-light.png" alt="Fleet at event 60: den-tower holds PAN-101, PAN-102 and PAN-103 with stalled sub-agents; shelf-mini is idle.">
</picture>

Fleet at event 60, before den-tower's three lost leases expire.

<img src="docs/screenshots/overview-mobile.png" width="260" alt="Mobile Overview at event 116, with the compact menu and attention queue first.">

The same Overview at 390 × 844, shown smaller here.

Overview, Fleet, Tasks, Inbox, Usage and Events share the scenario header.
Three scenarios ship in `public/demo`, selectable from the header or with
`?scenario=<id>`:

| id | Source | Events |
|---|---|---|
| `fleet` (default) | Recorded Relay run @ `130ce7b` (REL-023 Pantry refresh of REL-018): two simulated controller machines, process loss and lease recovery, usage exhaustion, commander inbox | 146 |
| `recovery` | Recorded Relay run @ `ad00f18` (REL-023 Pantry refresh of REL-009): worker process loss and lease expiry recovery | 97 |
| `synthetic` | Original hand-written story: a fleet controller and three-machine recovery, with approvals | 105 |

The recordings are Relay's `events.jsonl` copied verbatim by
`node scripts/import-recording.mjs <events.jsonl> <provenance.json> <out.json> <name>`,
which checks the file's sha256 against Relay's provenance. Every recorded event
was emitted by a real Relay process; the workers were simulated. Replay controls
step, play, pause and reset the ordered events; no real work is dispatched.

**The story.** Pantry is a fictional recipe and meal-planning app. Follow four
fleet acts: a machine drops out, the commander inbox, an exhausted usage window,
and a controller holding work with no sub-agents. The recovery run follows two
workers on attic-laptop. The presenter script is
[SwarmRelay demo/STORY.md](https://github.com/jggcabana/swarm-relay/blob/6979564/demo/STORY.md).
All work and verification results are simulated.

**Public GitHub Pages is not published.** This build is for local use.

## Design

[PRODUCT.md](PRODUCT.md) describes the operator and the product constraints.
[DESIGN.md](DESIGN.md) documents the built transit-information world: controller
route strips, lease-slot stops, hairline rules and colour reserved for state.
[ADR 0002](docs/adr/0002-operator-design-system.md) records the direction change.
The redesign used [Impeccable](https://github.com/pbakaus/impeccable) for its design
workflow, surface briefs and review gates.

## Run locally

Use Node.js 26 LTS (pinned in `.nvmrc`) and npm. With nvm, run `nvm install` and
`nvm use` first; nvm-windows users can install and select Node 26 explicitly.

```sh
npm ci
npm start
```

Open `http://localhost:4200`. Only package restore needs external network access;
the application uses local assets and needs no backend or credentials.
On Windows, use `npm.cmd` / `npx.cmd` if PowerShell wrappers fail.

## Static build and local smoke

```sh
npx ng build
pwsh ./scripts/smoke.ps1
```

The build writes static files to `dist/swarm-deck/browser`. The smoke script
requires PowerShell 7 and Node; it serves that directory on an ephemeral loopback
port, checks the HTML, referenced scripts/styles/favicon and synthetic scenario
over HTTP, then stops the server even if a check fails. It needs no backend,
credentials or external requests. This is an HTTP smoke, not a browser render test.

For an interactive check, serve that directory with a local static server and
open its loopback URL. Confirm the shared **SIMULATION / REPLAY** header and
scenario source above all six views, then use Step or Play to populate them.
The app runs from local assets after the package restore.

## Verify

```sh
npm test -- --watch=false
npx ng build
pwsh ./scripts/sync-skills.ps1 -Check
git diff --check
pwsh ./scripts/smoke.ps1
```

Tests use Vitest with jsdom and run without a browser download or watch mode.
The skill mirror check requires PowerShell 7. The production build is written to
`dist/swarm-deck/browser`. CI runs the mirror check, package restore, tests and
production build and the pinned Impeccable detector on Ubuntu.

## License

MIT. See [LICENSE](LICENSE).
