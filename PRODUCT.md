# Product

SwarmDeck is a live monitor of a running SwarmRelay; the replay is the static demo build for Pages. Start Relay with `demo/run-live.ps1` (relay only); the localhost-only Deck proxy reads `SWARM_RELAY_OPERATOR` server-side. Never serve the dev server on the network.

Live shows only real enrolled devices; mocks, feeders and recorded runs exist only in replay. A simulated event on a live stream raises a boundary alert; it is never quietly relabelled as live work.

<!-- impeccable:product-schema 1 -->

> Interview substitution: the owner's standing instructions delegate product decisions to the orchestrator, so the init interview did not run. Facts below come from the repository, `C:/src/portfolio-plans/05-swarm-deck.md` and `11-fleet-model.md`, and the owner's 2026-11-28 request. Facts marked *(inferred)* have no direct owner statement behind them.

## Platform

web

## Users

- **Primary: the operator (commander role).** A person running a SwarmRelay fleet: spare machines, each with one controller that leases a slate of tasks from a board and fans them out to sub-agents. They check in periodically during long runs, often on a second screen beside their editor or terminal *(inferred)*. Their job, in order: is the fleet healthy, what needs me now, where is each piece of work, what happened, and trace incidents through the read-only live monitor.
- **Secondary: a portfolio reviewer.** A hiring manager or engineer opening the static demo with no backend or credentials. Plan 05 calls the deck "the only thing a non-technical reviewer will open". They need to grasp what the swarm is doing within a minute without knowing the event contract.

## Product Purpose

SwarmDeck is the human-facing control plane for SwarmRelay. It turns the relay's ordered event stream into situational awareness across machines, controllers, sub-agents, tasks and leases, fleet messages, usage and approval requests. Every status, count and chart is derived by a pure reducer from the ordered events, so what the operator sees is reproducible from the stream.

Success: the operator spots a problem (a stalled or exhausted controller, an expired lease, an unanswered question, a pending approval) without hunting, can trace it to the task, attempt and event that caused it, and trusts that nothing on screen is invented.

## Positioning

Lease-authority fidelity: the deck shows what the relay actually decided, including superseded attempts, late telemetry that carries no authority, stream gaps and contract drift, rather than a smoothed dashboard. Recorded runs are real Relay output replayed verbatim, with provenance (Relay commit, sha256, event count).

## Operating Context

- Live monitors real enrolled devices with wall-clock freshness. Enroll a machine on the relay host and start Relay.Agent on it; see Relay `docs/demo/live.md`. The static replay retains play, pause, step, reset and speed with its replay clock.
- Vocabulary follows the Relay glossary: relay server, commander, operator, machine, controller, sub-agent, slate, lease, attempt, fencing token, board, board item (`boardRef`), message (WORK, QUESTION, STATUS).
- Relay exposes operator writes for worker control (pause, drain, resume), commander messages and acks. Deck monitors live events read-only; those writes and device enrollment remain on the relay host.

## Capabilities and Constraints

- Angular live monitor through a localhost-only relay proxy, with the operator credential kept server-side. The replay demo runs offline from static assets after restore. No CDN fonts.
- Live carries **LIVE** and **Live relay**; replay keeps **SIMULATION / REPLAY** and its source. Live telemetry has no SIM badge unless boundary evidence is detected; missing measurements stay unknown.
- `docs/contracts/` is a read-only copy of the Relay v0.1 contract; the deck never edits it.
- Unknown values stay unknown: null renders as unknown or a gap, never as zero.
- The v0.1 event stream omits the numeric fencing token; the deck says so rather than inventing one.
- Approvals are read-only: Relay has no approval endpoint.
- Undecided: GitHub Pages publication (parked).

## Brand Commitments

- Name: SwarmDeck. Sibling products: SwarmRelay (server), engineering-agent-skills.
- Simulated or replayed data is always labelled as such; provenance stays visible.
- No visual commitments are binding. Plan 05's "Monospace Web" direction is superseded by ADR 0002.

## Evidence on Hand

- `public/demo/fleet.json`: recorded Relay run, REL-018 @ ddc9d69, 148 events (default scenario).
- `public/demo/recovery.json`: recorded Relay run, REL-009 @ 326b354, 97 events.
- `public/demo/scenario.json`: synthetic three-machine story with approvals, 105 events.
- No testimonials, users, benchmarks or metrics exist; none may be fabricated.

## Product Principles

1. State over decoration: every pixel answers "is it healthy, what needs me, where is the work".
2. Attention first: the most urgent item is the first thing seen; healthy detail is one step away.
3. Provenance always visible: source, sequence and replay position are never hidden.
4. Honest uncertainty: unknown, stale, simulated and superseded are first-class states.
5. Traceable: every alert links to the entity and the event that produced it.

## Accessibility & Inclusion

WCAG 2.2 AA: status conveyed by text plus colour, full keyboard operation with visible focus, reduced-motion support, usable at 390 px wide.
