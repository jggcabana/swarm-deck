---
version: 1
slug: "src-app-features-fleet-fleet-ts"
primary_target: "src/app/features/fleet/fleet.ts"
related_targets: []
---

# Surface: Fleet

Mode: Operate. Target `src/app/features/fleet/fleet.ts` (replaces `features/topology`). It inherits the world and the route-strip grammar from the shell brief (`src-app-app-html.md`). The structure was shaped directly, without a surface roll.

## Job

Answer "which machine and controller is doing what, and which one is in trouble". Then drill into one controller: its slate, its sub-agents, its usage and its recent events.

## Structure

- **Toolbar:** a filter with All and Needs attention (a segmented control), and counts ("2 machines · 2 controllers · 5 of 6 slots held").
- **Lines list (main column):** one block per machine.
  - The header row shows the machine bullet (ink disc), the machine name and id, a status word, the heartbeat age on the replay clock, and CPU/RAM figures with a SIM tag when they are simulated. Unknown values are shown as "unknown".
  - Under the header, one route strip per controller, carrying its fixed furniture: controller id and role/runtime, status word, worker state, slate `n / cap` as filled or hollow slot marks (each filled slot shows the task's boardRef and links to it), and the usage window % against 100 with a band (available, high or exhausted) and when it resets.
  - Sub-agents sit indented under their slot: sub-agent id, runtime, task and state.
  - The warning row "Holds N leases, 0 sub-agents running" uses `idleWithWork` and is amber.
  - An offline machine desaturates its whole block to grey and shows its reason.
- **Inspector (right, 360 px; a sheet under 1024 px):** shows the selected machine or controller with every field, its capabilities, its last progress, its control history (ControlIssued), and its last 10 events (`#seq`, type, summary) with "Replay to here".
  - A "Controls" group (pause, drain, resume) is specified for live mode only and is not rendered while replaying.
- The selection lives in the URL (`#/fleet?node=<machineId>/<controllerId>`). Esc closes the inspector.

## States

- **Empty (event 0):** "No machines have registered yet. Press Play or Step to replay registrations."
- **Filter with no matches:** "Every controller is in service."
- **Stale data:** a heartbeat older than the threshold shows "last heartbeat 45 s ago" in amber.
- **Range:** 1 to 12 machines, 1 to 4 controllers each, capacity 1 to 8 slots.

## Data

Read-only selectors: `agentFleet()`, `agentStatus()`, `machineStatus()` and `agentUsage()` from `core/projections/selectors.ts`, plus `selectViews().machines`. The UI copy says "controller" and "sub-agent", never "agent".
