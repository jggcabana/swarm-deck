# 0003 Deck is a live monitor first; replay is the demo build

- Status: accepted (owner decision, 2026-11-29)
- Supersedes: the replay-first framing in ADR 0001 ("Consequences") and `portfolio-plans/05-swarm-deck.md` ("future live transport"). The event contract, the reducer and ADR 0002's design system are unchanged.

## Context

Deck shipped as a browser-only replay of recorded SwarmRelay runs. `DeckState` always loads a JSON recording, and `?scenario=` picks which one. The owner restated the product on 2026-11-29: Deck is a dashboard for monitoring a running relay as events happen. The replay exists so that visitors to the GitHub profile can see what it looks like, because GitHub Pages is static hosting and cannot run the relay.

## Decision

1. **Live is the default.** In the default build (`ng serve`, `ng build`), `/` opens a `LiveSource`. `LiveSource` implements `EventTransport` and polls the relay's `GET /events?after=<watermark>&limit=500` every second. It folds events with the same `reduceEvent` the replay uses.
2. **Replay is opt-in.** `?replay=fleet|recovery|synthetic` selects a recorded run, and old `?scenario=` links redirect to it. A "Recorded runs" switch in the masthead reaches the replays.
3. **There are two build targets.** `ng build -c demo` is the replay-only build for Pages: `LiveSource` and the Live switch are compiled out by environment file replacement, and `/` opens the fleet recording.
4. **The credential stays out of the browser.** The `ng serve` proxy forwards `/relay/*` to `127.0.0.1:5080` and adds the operator bearer from an environment variable. The dev server is pinned to `localhost`.
5. **States are honest.**
   - Live never falls back to a replay silently.
   - When the relay is unreachable, Deck says "Relay not connected". When no device is enrolled, it says "No devices registered yet". Neither state shows green KPIs.
   - Live mode shows a pill with the connection state and "last event Ns ago". Simulator work is labeled "simulated work".
   - In live mode, a one-second wall clock drives the stale, offline and stall selectors.
6. **Deck stays read-only.** It has no enrollment UI and no agent controls; the commander enrolls devices on the relay host.

## Rejected

- Live as a scenario (`?scenario=live`): it keeps replay as the product.
- A route restructure or a landing hub: about 300 lines for no gain on Pages, and it breaks deep links.
- SSE or websockets: they need new Relay work, and a one-second poll is enough.
- A hosted cloud relay: it costs money and is an external service, so it falls under a hard gate.
- Putting the operator bearer in the browser.

## Consequences

The app specs that assume the fleet default move to the demo configuration. The smoke test runs against the demo build and checks that no live code is in it. The Impeccable gates keep using the recordings, and live mode gets its own browser check. Serving the live build without `ng serve` (Relay serving Deck, with operator sign-in) is a follow-up. Reversible: both sources sit behind the same transport interface.

## Amendment 2026-11-29

DCK-026: the live shell never renders the recorded-run picker or replay controls; replay keeps its picker. Live reaches recordings only through full-navigation links to `?replay=` (the not-connected state's "Open recorded runs" and the live dock's "Recorded runs"), so a page is always wholly live or wholly replay. `app.boundary.spec.ts` pins the replay-only selectors.

Owner correction: live is live. Live shows only real enrolled devices; mocks, feeders and recorded runs exist only in replay. This supersedes the original simulated-work label and the REL-024 simulator-based live demonstration above. REL-026 makes `pwsh ./demo/run-live.ps1` start the relay only. Enroll each machine on the relay host and start Relay.Agent on it; see Relay `docs/demo/live.md`.

A clean live stream reads LIVE / Live relay. Heartbeat CPU and RAM are real measurements, with absent values shown as unknown and no SIM badge. Any event declaring simulation on the live stream raises one boundary alert naming the machine, agent and first sequence; affected Fleet machines retain an error-tone SIM mark for that stream. The data remains visible for diagnosis. This evidence includes simulated resources, usage, approvals and runtime registration. A later clean heartbeat does not erase evidence; stream replacement resets it. Replay labels, badges and recordings are unchanged.
