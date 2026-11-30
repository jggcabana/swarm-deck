# SwarmDeck

**A control-room screen for a team of AI coding agents.** When several machines are doing engineering work at once, SwarmDeck shows on one page who is working, what is stuck, and what needs a person, in plain sentences rather than logs.

> **Status: proof of concept.** SwarmDeck is a working prototype built to explore how a team can supervise AI agents safely. It is not a commercial product. See [What's next](#whats-next).

**Try it:** https://jggcabana.github.io/swarm-deck/ (a recording of a real run, clearly labelled as a simulation; nothing to install).

## Why it exists

AI coding agents are fast, but a team running many of them at once quickly loses track: which machine is busy, which task stalled, which agent ran out of its usage allowance, and which question is waiting for a human. SwarmDeck answers those questions at a glance:

- **Problems come first.** The Overview page lists what went wrong, where, and since when, before anything else.
- **Every machine is visible.** Each machine is drawn as a line and each task as a stop on it, so idle capacity and stuck work stand out.
- **Live and recorded never mix.** A page is either watching real machines or replaying a recording, and it says which in large type at the top. Test data can never pass for real work.
- **It only watches.** SwarmDeck cannot start, stop or change work, so it is safe to put in front of anyone.

It is the companion screen for [SwarmRelay](https://github.com/jggcabana/swarm-relay), the service that hands out the work.

## How it was built

Both projects were built as an experiment in a *software factory*: I acted as the technical lead, writing the plans, design decisions and acceptance checks, while a small fleet of AI coding agents did most of the implementation, each in its own isolated copy of the code. Every change was reviewed and merged by me, and the project's decision records (`docs/adr/`) and `NOW.md` log show the reasoning behind each call.

## What's next

This version answered the question "can a small team of agents build and run a reliable tool under human direction?" A v2 would take it further:

- **Agent-native SwarmDeck.** Rebuild the screen on a current agent-native framework so that agents and people share the same interface: you could ask the dashboard "why is this task stuck?" and get an answer, and agents could report and request help through the same channel.
- **Act, not just watch.** Carefully scoped actions, such as pausing a machine or reassigning a task, with approval and an audit trail.
- **Real workloads.** Connect to SwarmRelay v2 running real agents on real repositories, instead of simulated workers.
- **Team views.** Usage and cost per team, and trends over days rather than a single run.

---

## For engineers

SwarmDeck is a live monitor of a running SwarmRelay; the replay is the static demo build for Pages. Its six views derive status, counts and charts from the ordered event stream through a pure reducer. Deck is read-only.

Live shows only real enrolled devices; mocks, feeders and recorded runs exist only in replay. A simulated event on a live stream raises a boundary alert; it is never quietly relabelled as live work. The recorded-run picker and the replay transport exist only in replay; live reaches recordings only through a full page load of `?replay=<id>`, so a page is always wholly live or wholly replay.

**What you are looking at.** An operator console replaying the fictional Pantry
fleet story in the static demo. Every replay view is labelled **SIMULATION / REPLAY**: workers, work and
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
`?replay=<id>`:

| id | Source | Events |
|---|---|---|
| `fleet` (demo default) | Recorded Relay run @ `130ce7b` (REL-023 Pantry refresh of REL-018): two simulated controller machines, process loss and lease recovery, usage exhaustion, commander inbox | 146 |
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

The [public demo](https://jggcabana.github.io/swarm-deck/) is this replay-only build (`ng build -c demo --base-href /swarm-deck/`, published to the `gh-pages` branch). Live is compiled out: it never contacts a relay, and every view is labelled SIMULATION / REPLAY.

### Design

[PRODUCT.md](PRODUCT.md) describes the operator and the product constraints.
[DESIGN.md](DESIGN.md) documents the built transit-information world: controller
route strips, lease-slot stops, hairline rules and colour reserved for state.
[ADR 0002](docs/adr/0002-operator-design-system.md) records the direction change.
The redesign used [Impeccable](https://github.com/pbakaus/impeccable) for its design
workflow, surface briefs and review gates.

### Run locally

Use Node.js 26 LTS (pinned in `.nvmrc`) and npm. With nvm, run `nvm install` and
`nvm use` first; nvm-windows users can install and select Node 26 explicitly.

```sh
npm ci
npm start
```

Open `http://localhost:4200`. This is the live monitor. In the SwarmRelay checkout,
start `pwsh ./demo/run-live.ps1` (relay only). Set `SWARM_RELAY_OPERATOR` in the environment
of the terminal that starts Deck, using the operator credential issued on the
relay host. The dev proxy forwards `/relay/*` to `127.0.0.1:5080` and adds the
bearer server-side. Never copy it into browser code, URLs, logs or bundle files.
**Never serve this dev server on the network; keep the localhost host setting.**

No relay or no credential shows connection guidance, never a replay fallback.
A connected empty relay asks you to enroll a machine on the relay host and start
Relay.Agent on it; see SwarmRelay `docs/demo/live.md`. Live CPU and RAM are real
heartbeat measurements; absent values remain unknown. If simulation crosses the
live boundary, one alert names its first event and Fleet keeps an error SIM mark.
The data remains visible for diagnosis; replay retains its simulation labels.
Choose a recorded run in the masthead, or open `?replay=fleet#/overview?at=116`.
Old `?scenario=` links redirect to `?replay=` while retaining the hash and position.
For a replay-only dev server, run `npx ng serve -c demo`.

On Windows, use `npm.cmd` / `npx.cmd` if PowerShell wrappers fail.

### Static build and local smoke

```sh
npx ng build -c demo
pwsh ./scripts/smoke.ps1
```

The demo build compiles out the live transport and Live choice. The smoke script
builds this configuration and rejects bundles containing the live endpoint or
LiveSource. The build writes static files to `dist/swarm-deck/browser`. The smoke script
requires PowerShell 7 and Node; it serves that directory on an ephemeral loopback
port, checks the HTML, referenced scripts/styles/favicon and synthetic scenario
over HTTP, then stops the server even if a check fails. It needs no backend,
credentials or external requests. This is an HTTP smoke, not a browser render test.

For an interactive check, serve that directory with a local static server and
open its loopback URL. Confirm the shared **SIMULATION / REPLAY** header and
scenario source above all six views, then use Step or Play to populate them.
The app runs from local assets after the package restore.

### Verify

```sh
npm test -- --watch=false
npx ng build
npx ng build -c demo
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
