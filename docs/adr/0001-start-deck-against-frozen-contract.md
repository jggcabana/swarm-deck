# 0001 Start SwarmDeck against the frozen v0.1 contract

Status: accepted, 2026-11-27

## Context

The roadmap gated SwarmDeck behind a verified SwarmRelay lease and recovery demo. The Monday simulation needs both repositories, and the Relay recovery demo will not land until the weekend.

## Decision

Build SwarmDeck now against the frozen v0.1 event contract and its fixtures, copied read-only from SwarmRelay `b9a270fd62acc682b413919d4d49686914c5e517`. Hand-written fixtures drive reducer tests and are labeled synthetic. When SwarmRelay records the two-worker failure and recovery run, SwarmDeck replays that `events.jsonl` as the primary scenario, labeled with its source commit.

## Rejected

Waiting for the Relay gate. It would leave too little time to build and verify the views.

## Consequences

The reducer may need adjustment when the recording reveals event patterns the fixtures miss. Contract changes still originate in SwarmRelay. Reversible: the replay source is swapped behind the same transport interface.
