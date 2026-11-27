---
version: 1
slug: "src-app-app-html"
primary_target: "src/app/app.html"
related_targets: ["src/app/features/overview/overview.ts","src/app/features/replay/replay-controls.ts"]
---

# Surface: shell and overview

Mode: Operate. Primary target `src/app/app.html` (shell); related: overview `src/app/features/overview/overview.ts`, replay bar `src/app/features/replay/replay-controls.ts`.

## Job and audience

The operator (commander) glances at the deck on a second screen between editor sessions and must answer, in order: is the fleet healthy, what needs me, where is the work. A portfolio reviewer must grasp the same in a minute without knowing the event contract. Every view keeps the SIMULATION / REPLAY label and the scenario provenance.

## Direction contract

THESIS: The fleet is a transit system. Each controller is a line, its leased tasks are the stops it is serving, and the deck reads like a service-status board, not a grid of KPI cards. It refuses the category default of a dark dashboard of metric tiles.

OWN-WORLD: Public transit information design (Unimark-era signage): a black band carrying the product name and the mode plate, a cool off-white ground, white panels on hairline rules, ink-black type in a workhorse grotesque, round ink bullets marking machines, and state colour used only where it means something (green in service, blue running, amber degraded, red stopped, grey unknown). The selection is a reversed ink plate. No other hue.

STORY: The operator sees at once whether every line is in service, sees each disruption as a plain sentence with where and since when, follows it to the controller, task or event, and can scrub the replay to the moment it began.

FIRST VIEWPORT: The black band (wordmark, scenario select, mode plate with Relay commit and event count). Below it, the replay bar: transport, speed, position, and the route strip with incident stops. A left rail with Overview, Fleet, Tasks, Inbox, Usage, Events, each with a live count where one exists. The work area leads with "Needs attention" (two thirds), beside "Line status" (one third). Task flow and recent events sit below.

FORM: Grounded candidate 5 of 7 (transit diagram and signage, after flight strips, the orchestral score, the railway timetable and the container bay plan; ahead of the Munich 1972 identity programme and the lab notebook). seed: a995b8b795266c85.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Raises from declined challengers

- From the airline timetable (declined): state is a mark in a fixed cell. Lease slots are fixed cells, filled when held and hollow when free, and rank inside dense tables is carried by weight and reversal, not size.
- From the catalog sleeve (declined): every event's sequence number is its canonical address. `#87` appears wherever an event is cited and is a jump target.
- From the character roster (declined): each controller has fixed personal furniture, so the same fields sit in the same positions on every line, and offline lines desaturate to grey.
- From the cassette j-card (declined): capacity is a hard budget. Slate n/cap and the usage window percentage are always shown as a running figure against the limit, right-aligned.
- From the type specimen (declined): one strict vertical rhythm (4 px base) and hierarchy carried by a short, fixed type scale.
- Competitive and not built: Japanese high-density modules (it holds on product clarity but loses on audience identification). Not chosen: IMPECCABLE'S PICK, flight progress strips in a controller's bay (the strongest literal fit, but also the familiar reading of the word "controller").

## Signature move

The route strip. The same strip grammar is used twice: each controller's strip on Fleet and in Line status (stops are lease slots), and the replay scrubber (stops are incidents such as stall, offline, exhaustion, approval and violation; the cursor is the current position). The strip is keyboard operable as a slider, with arrows, Home and End, and each incident stop is focusable and labelled.

## World specification (until DESIGN.md is documented from the build)

- Ground: a cool tinted neutral, not cream. Panels are white, with 1 px hairline rules. The band is near-black with white type. A dark theme follows `prefers-color-scheme` as a token remap: ground and panels go dark, the band stays black with a hairline, and the state colours lighten to keep AA.
- Type: the UI uses `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Data identifiers (`#seq`, IDs, commits, timestamps) use `ui-monospace, "Cascadia Mono", Consolas, monospace` with tabular numerals. Mono is never used for labels or prose.
- Fixed rem scale, ratio about 1.2: 12 / 13 / 14 (base) / 16 / 19 / 23 / 28 px. The minimum is 12 px. Weights are 400, 600 and 700.
- Spacing on a 4 px base. Table rows are 36 px. The rail is 208 px. The band is 48 px.
- Radius: 0 on panels and bands, 3 px on controls, round on bullets and slot marks.
- Elevation is flat. One overlay shadow is used, for popovers and the narrow-screen inspector only.
- Motion lasts 150 to 200 ms with ease-out and is used for state only. The scrubber cursor moves by transform. Reduced motion makes changes instant. There are no pulsing dots.
- State vocabulary (text and colour, always both): In service, Running, Idle, Stalled, Paused, Draining, Exhausted, Offline, Unknown, Awaiting approval, Failed, Superseded.

## States and ranges

- Event 0 (empty projection): every area teaches what will appear and points to Play or Step.
- From 1 to 12+ controllers and from 1 to 40 tasks. Long IDs wrap or truncate with a full title. The attention queue ranges from 0 to about 20 items.
- Stream gap or snapshot required: a red band alert above the work area. A closed replay: an alert with Reload.

## Interaction and layout

- Hash routes: `#/overview` (default), `#/fleet`, `#/tasks`, `#/inbox`, `#/usage`, `#/events`. Entity deep links take the forms `#/fleet?node=` and `#/tasks?task=`. `?scenario=` is kept.
- Attention items, in severity order: stream gap, policy violation, failed or poisoned task, exhausted or offline controller, stalled controller, a controller holding leases with no sub-agents, pending approval, unacked QUESTION, rejected result. Each item shows a severity mark, a plain sentence, the entity link, and "since #seq · time". Its Show action seeks the replay to the onset.
- At 390 px: the band keeps the wordmark, the mode plate and a menu button, and the rail becomes a disclosure menu. The replay bar wraps to transport plus position on one row and the full-width strip on the next. Panels stack, with Needs attention first.

## Constraints and open decisions

- Offline only: no CDN fonts, icons or requests. The only icons are inline SVG (play, pause, step, reset, menu, chevron), never glyphs or emoji.
- Live-only controls (pause, drain and resume a controller; message; ack) are specified on Fleet and Inbox but are not rendered while replaying.
- The direction contract never enters source or the DOM.
