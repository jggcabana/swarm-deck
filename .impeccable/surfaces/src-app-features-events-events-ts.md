---
version: 1
slug: "src-app-features-events-events-ts"
primary_target: "src/app/features/events/events.ts"
related_targets: []
---

# Surface: Events

Mode: Operate. Target `src/app/features/events/events.ts` (replaces `features/communications`). It inherits the world from the shell brief. The structure was shaped directly, without a surface roll.

## Job

Answer "what exactly happened, in order". The event log is the source of truth behind every other view.

## Structure

- **Filter bar:**
  - an event type select, grouped into Fleet, Tasks and leases, Messages, Usage and Policy
  - machine and controller selects, where the controller list narrows to the chosen machine
  - task search
  - a "Follow replay" toggle
  - an active-filter count with a Clear action
- **Dense table:** `#seq` (mono, right-aligned), replay time, type, machine, controller, task, then the summary. It is virtualised or windowed once it passes 500 rows.
  - The row at the replay cursor is marked.
  - Each row has a "Replay to here" action that seeks.
- **Row expansion:** shows the payload as a definition list, never raw JSON by default, with a "Copy JSON" button. It also shows the eventId, correlationId and attemptId.

## States

- **Event 0:** "No events replayed yet."
- **Filter with no matches:** names the active filters and offers Clear.
- **Range:** 97 to 148 events today. The design must hold to at least 5,000.

## Data

`selectViews().communications`, generalised to every event: the replayed prefix of the scenario plus `describeEvent()`.
