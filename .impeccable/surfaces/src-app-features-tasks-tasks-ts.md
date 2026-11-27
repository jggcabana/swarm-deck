---
version: 1
slug: "src-app-features-tasks-tasks-ts"
primary_target: "src/app/features/tasks/tasks.ts"
related_targets: []
---

# Surface: Tasks

Mode: Operate. Target `src/app/features/tasks/tasks.ts`. It inherits the world from the shell brief. The structure was shaped directly, without a surface roll.

## Job

Answer "where is task X, who holds its lease, and what happened to it", and show what is stuck.

## Structure

- **Toolbar:**
  - a search box over title, id and boardRef
  - status filter chips with counts
  - an "Approvals" switch that shows only tasks with pending approvals
- **Table:** grouped into sections, in this order. Each section header is a sticky row showing its count; empty sections collapse.
  1. Needs attention: failed, poisoned, blocked, awaiting approval, expired
  2. In progress: leased, running
  3. Queued
  4. Done: completed
  5. Cancelled
- **Columns:** Task (title, with the id in mono below it), Board item, Owner (machine bullet and controller), Status word, Progress (a thin bar with %, or "unknown"), Lease expires (relative to the replay clock, amber under 30 s), Attempts (n).
  - Table header buttons sort the columns.
- **Inspector (right; a sheet when narrow):** shows the selected task.
  - Summary and reason.
  - Dependencies, as links that turn green when done.
  - Required capabilities.
  - Approvals: request, impact and resolution, marked "read-only: Relay has no approval endpoint".
  - The attempt history as a vertical route strip: each attempt is a stop with lease id, owner, acquired and finished times and status. Superseded and expired attempts are struck through, the current attempt is reversed, and late telemetry is labelled "no authority".
  - Verification legs on completion.
  - The line "Fence: not carried by the v0.1 event stream".
  - Selection in the URL: `#/tasks?task=<id>`.

## States

- **Event 0:** "No tasks yet. Tasks appear as the board publishes them."
- **No search matches:** shows the query and a Clear button.
- **Range:** 1 to 40 tasks and 1 to 5 attempts each. Long titles wrap to 2 lines and then truncate, with the full title on hover and in the inspector.

## Data

`selectViews().tasks` plus a pure grouping and sort selector, with specs. `boardRef`, `progressPercent` and `subagentId` from the projection.
