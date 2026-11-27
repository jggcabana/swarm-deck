---
version: 1
slug: "src-app-features-usage-usage-ts"
primary_target: "src/app/features/usage/usage.ts"
related_targets: []
---

# Surface: Usage

Mode: Operate. Target `src/app/features/usage/usage.ts`. It inherits the world from the shell brief. The structure was shaped directly, without a surface roll. The implementer loads the `dataviz` skill before writing chart code.

## Job

Answer "who is close to their usage window, when does it reset, and how hard are machines working". This is budget awareness, not cost accounting.

## Structure

- **Fleet line:** a single sentence row: "Tokens in 1.2 M · out 310 k across 2 controllers · 1 exhausted · 0 stale". It uses `fleetUsage()` and states the missing and stale counts honestly.
- **Small multiples:** one panel per controller in a responsive grid of equal panels.
  - Panel header: controller and machine bullet.
  - Chart: the window % over replay time as a stepped line from UsageReported points, on a shared y-axis from 0 to 100 with reference rules at 80 (high) and 100 (exhausted). Gaps are drawn where values are unknown, never zero. The onset of exhaustion is marked. The current value is labelled at the line end.
  - Footer: tokens in and out, source, as-of time and reset time.
- **Machines table:** CPU % and RAM %, with the last value and a sparkline, tagged SIM when `simulated`, and "unknown" for null values.
- Hovering or focusing a chart point shows a tooltip with value, `#seq` and time. Clicking the point seeks the replay.

## States

- **No usage reported:** "No usage reported yet. Controllers report usage with their heartbeats."
- **A controller with no reports:** its panel shows "unknown" and an empty plot, not a flat zero line.

## Data

`state.usage` (UsageReport[] per controller), `agentUsage()`, `fleetUsage()`, `machine.resources`. SVG only, no chart library.
