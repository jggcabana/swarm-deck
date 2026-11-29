# ADR 0002: Operator design system replaces the Monospace Web direction

- Status: accepted (orchestrator, delegated; owner audits after the fact)
- Date: 2026-11-28
- Supersedes: `portfolio-plans/05-swarm-deck.md` §Visual direction (all-monospace, square corners, character grid)

## Context

The MVP deck is correct, but it reads as text dumps. There is one scrolling page of bordered panels, everything is monospace, and much of the computed data is never shown (lease slates, sub-agent load, ack state, usage history). The owner asked for a designed operator console, built and reviewed with Impeccable (pbakaus/impeccable, skill v4.11.1, engine 0.1.31). Impeccable's craft floor bans "monospace as a stand-in for technical". Its redesign rule replaces the old look rather than polishing it.

## Decision

1. Run Impeccable's existing-app redesign flow: init (PRODUCT.md), a baseline critique, a direction roll, and surface briefs in `.impeccable/surfaces/`. Each surface is then built in its own DCK brief. DESIGN.md is written from the built world by Impeccable's documenter at the end of DCK-012, not before the build.
2. Direction: a transit-information world, selected by the Impeccable roll (seed `a995b8b795266c85`, grounded candidate 5 of 7). It uses a black band, a cool neutral ground, white panels on hairline rules, a workhorse system grotesque for the UI, monospace only for data identifiers, ink bullets for machines, and colour reserved for state. The signature move is the route strip: controllers as lines with lease slots as stops, and the same grammar drawn as the replay scrubber with incident stops.
3. Information architecture: hash-routed views for Overview (attention queue and line status), Fleet, Tasks, Inbox, Usage and Events, under a persistent replay bar. Light is the designed theme. A dark theme follows `prefers-color-scheme` as a token remap.
4. Kept from plan 05: colour carries meaning only, and status always appears as text plus colour. Also kept: AA contrast, keyboard operation, reduced motion, the SIMULATION / REPLAY label and provenance on every view, and no heavy UI framework.
5. Impeccable is installed globally, with no hooks, no telemetry and no Live Mode:
   - A project install would break the `sync-skills -Check` mirror.
   - The hooks run outside permission prompts.
   - Live Mode's Apply can spawn an agent with bypassed permissions.

   The detector runs explicitly as a verification leg, and from DCK-017 onwards in CI.

## Process deviations

These are recorded so they can be audited.

- The init interview and the direction decision page were not presented. The owner's standing instructions delegate these choices. PRODUCT.md labels its inferred facts. The roll's assigned direction was taken, and the challengers' verdicts and raises are recorded in the shell surface brief.
- No baseline DESIGN.md was documented, because the old look is evidence, not authority. The baseline critique in `docs/handoffs/DCK-009.md` records it instead.
- The Fleet, Tasks, Inbox, Usage and Events structures were shaped directly inside the established world. No per-surface roll was run.

## Consequences

- UI specs that select by copy will change. Specs now select by role and `data-*` attributes, and the core and recorded specs stay unchanged.
- Each DCK-010 to DCK-017 brief must pass the Impeccable gates as well as the existing ones:
  - the detector reports no primary findings
  - the audit has no P0 or P1 findings and scores at least 16/20
  - the critique has no P0 or P1 findings, and every scored heuristic is at least 3
- Reversible: re-roll with `concept-seed --scope direction --mode operate --from a995b8b795266c85 --reroll 1`, or revert this ADR and the briefs.

## Amendment 2026-11-29: state-report motion

The owner permits motion that reports real state changes: a heartbeat arrived or a new event/attention item arrived. DCK-023 adds a short, single ring sweep (600 ms) keyed to a fresh machine's heartbeat timestamp, and a background-tint arrival fade (800 ms). Durations and the tint are named tokens; existing state/text contrast remains unchanged. This is an exception to the earlier blanket no-pulsing-dots wording, not permission for synthetic activity.

No timer, frame counter, loop, page entrance, source switch or replay seek may manufacture the report. Transport next notifications earn feedback; reset notifications clear it. A stale or Offline machine has no alive mark. Reduced motion suppresses the sweep and fade, preserving the static state and status text. Decorative entrance animation and looping pulses remain prohibited. Live heartbeat freshness is 90 s for three 30 s beats; recorded replay keeps its 30 s threshold and original offline moments.
