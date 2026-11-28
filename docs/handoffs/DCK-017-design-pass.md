# DCK-017 design pass (orchestrator)

The orchestrator reviewed main @ 7da911c at commit level, using `impeccable shot` captures at 1440x900 (dark) and 390x844. Overview, Fleet, Inbox, Events and Usage were reviewed; Tasks is added after DCK-014 merges. Each finding below is a fix for DCK-017 part B. Severity follows Impeccable P0 to P3.

## Cross-cutting

1. **[P2] Slash tuples and duplicate facts are back.** Examples: "Usage: available / 0.062%", "0.062% / 100", "0 / 2 agents busy / online", "commander/commander". Fix:
   - Show figures as values against a limit: "0.06 % of window", "0 of 2 controllers running".
   - Drop the usage band word ("available"), because the meter and the conflict line already carry it.
   - Never print a name twice. When the name equals the ID, show it once; show the mono ID only when it differs from the name.
2. **[P2] Glossary drift.** "agents" still appears in the Line status summary, and "Open entity" is jargon. Fix: use "controllers" or "sub-agents" for the first. Replace the second with the entity's own name, e.g. "Task exhaust-1" or "Controller fleet-one".
3. **[P2] The conflict tone is inconsistent.** The "Worker reports exhausted; last usage report …" line is red on Overview and amber on Fleet and Usage. Fix: amber (warning) everywhere. It is a data disagreement, not a stopped state.
4. **[P3] Copy.** "Completion rejected by the controller.." has a double period. Generally, the sentence builders must not append a period to text that already ends with one.
5. **[P2] The masthead at 390 px is 210 px tall.** The caption wraps to four lines. Fix: on narrow widths, clamp the caption to one line with an ellipsis; the full text stays in its accessible name and opens on tap. Also put the speed group and the time on the transport row.

## Overview

6. **[P2] Attention rows have two disconnected actions**: "Open entity" on the left and "Show" floating far right. Fix:
   - Make the sentence's entity the link, so "Task exhaust-1" opens the task.
   - Put the seek action next to the onset as one control, "since #118 +00:33.3", that replays to that event, with the accessible name "Replay to event 118".
   - Remove the separate "Show".
7. **[P2] The Overview sits inside an extra bordered page frame** (nested-card feel). No other route has one. Fix: remove the frame so Overview matches the other routes.
8. **[P3] Line status meter text "0.1 of 100".** Fix: "0.06 % of window". Keep the slot strip larger; it is the signature move. Give its stops the same size as the replay strip's stops.

## Fleet

9. **[P2] Controller usage column is five stacked lines of label noise.** These are "Usage: available / 0.062%", "0.1 of 100", "Resets unknown", "simulated · fresh" and "New leases: …". Fix: one meter row, "0.06 % of window · simulated · fresh", then one line "Resets unknown · New leases stopped: usage exhausted".
10. **[P3] "Worker state: exhausted" repeats the status, and "Worker state: unknown" adds nothing.** Fix: show the worker state only when it adds information beyond the effective status.
11. **[P2] The controller name has no affordance.** It is plain bold text, but it opens the inspector. Fix: style it as a link or button (underline on hover and focus, pointer cursor) with the accessible name "Inspect controller …".

## Inbox

12. **[P2] Density.** Each message card is about 200 px tall, so 12 messages need several screens, and the detail pane is empty space. Fix:
    - Compact list rows of 56 to 64 px:
      - line 1: type tag, sender → recipient, #seq and time, right-aligned
      - line 2: the summary
      - line 3: the task link and ack state, inline
    - Show the first message's detail by default (or the latest unacknowledged one) instead of an empty pane.

## Events

13. **[P1] Rows are about 96 px tall.** The stacked "Replay to here" and "Payload" buttons wrap. This defeats a dense log. Fix:
    - Make `#seq` the replay link (the "every event's #seq is its canonical address" raise), with the accessible name "Replay to event 125".
    - Clicking the row, or a compact disclosure chevron, expands the payload.
    - Remove the Actions column.
    - Target 36 px rows.
14. **[P2] "Routine" is printed under every routine type.** Fix: show a tier only when it is not routine, as the accent and a word on failure, expiry, rejection, approval and violation rows.
15. **[P3] Commander links.** "commander" appears as a link in the Machine and Controller columns. Fix: plain text, since it is not a fleet node.
16. **[P2] At 390 px the table scrolls sideways and the filters take a whole screen.** Fix:
    - Below 768 px each event becomes a stacked row: #seq and time, then the type, then the summary, then the entity links.
    - The filters collapse into a "Filters (n active)" disclosure.

## Usage

17. **[P2] Axis labels collide with the plot.** "80 high" overlaps the y-axis line, and the plot uses about 60% of the panel width while the value label sits far right. Fix:
    - Put the threshold labels outside the plot on the left, or at the right end above the rule.
    - Let the plot span the panel.
    - Label the current value at the line end, inside the panel.
    - Format it as "0.06 %"; drop "/ 100".
18. **[P3] Near-zero series are invisible against 0 to 100.** Keep the honest scale, and add the current value in the panel header ("0.06 % of window") so small values read without the chart.

## Tasks (main @ 16b1b4e)

19. **[P1] `shortId` truncates readable IDs** to "exhaust-" and "idle-", so the ID is useless.
    - Fix: shorten only opaque IDs (32-hex, UUID, or longer than 20 characters with no word characters); show readable IDs in full.
    - Apply this everywhere `shortId` is used.
20. **[P2] Table headers don't line up with their cells.** Headers are centred while cells are left-aligned, and the Attempts header sits far right of its values. Group header rows are centred.
    - Fix: left-align text columns and right-align numeric columns, both header and cells.
    - Left-align group headers as sticky section rows.
21. **[P2] The filter chip row shows nine chips, most at zero.** That is more than four choices.
    - Fix: All, plus one chip per table group (Needs attention, In progress, Queued, Done, Cancelled).
    - Hide groups with a count of zero, and list the statuses inside each group in its tooltip-free label, e.g. "Needs attention 3".
22. **[P2] Not-applicable values render as "unknown".** Queued tasks show progress "unknown" and lease expiry "unknown". Failed tasks show "none: failed".
    - Fix: keep "unknown" for genuinely unknown values only.
    - For not-applicable values, show "Not started" for progress and "No lease" for lease expiry, and use "None (failed)" or "None (queued)".
23. **[P2] The extra bordered page frame** (also #7 on Overview). Fix: remove it on Tasks too. No route has a page frame.
24. **[P3] The Board item column repeats the task ID** when they are equal. Fix: when boardRef equals the task ID, show the ID once under the title and drop the duplicate cell text.
25. **[P3] The task title is the only link.** Fix: the whole row opens the inspector (pointer cursor and hover background), while the title stays the accessible link.

## Not in part B

Names such as "Original synthetic exhaust-1" and "synthetic-controller-fleet-one" come from SwarmRelay's simulator. They are fixed upstream by REL-023 (the meaningful story names), then re-imported in DCK-018. Part B must not hand-edit `public/demo/*.json`.