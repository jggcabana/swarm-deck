# ADR 0004: First-run tour, one per mode

Status: accepted 2026-11-29 (orchestrator, owner ask)

## Context

The owner asked for a first-time tutorial in the common coach-mark form: a focused element, a dimmed page and an anchored tooltip. Deck has two hard-bounded modes (ADR 0003): live shows only real enrolled devices; replay is the labelled simulation of recorded runs.

## Decision

Build an in-house tour (no dependency) with two separate step lists, one per mode, selected only by `deck.live()`. Each mode remembers completion separately.

Boundary rules:
- The live tour targets only live elements and never mentions playback, recordings, simulation or the picker. A spec fails if a live step targets a replay-only selector or its copy matches /replay|record|simulat|scenario|play/i.
- The replay tour states on its first step that the run is a recording with simulated workers.
- A step with no target in the DOM is skipped. Neither tour adds data, devices or events to make a step work.

## Rejected

- Driver.js or Shepherd: a dependency for about 200 lines of positioning, and their default look fights the band world.
- One shared tour with mode-dependent copy: it blurs the boundary, and one dismissal would hide both.
- A sandbox tutorial mode: Impeccable's onboard playbook rejects a tutorial disconnected from the real product; replay already is the safe sandbox.

Reversible.
