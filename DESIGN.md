---
name: SwarmDeck
description: A replayable fleet service-status board.
colors:
  light-ground: "#EDF0F3"
  light-panel: "#FFFFFF"
  light-band: "#111418"
  light-band-ink: "#FFFFFF"
  light-band-ink-2: "#B4BCC4"
  light-band-edge: "#111418"
  light-ink: "#15191E"
  light-ink-2: "#4F5965"
  light-hairline: "#D3D8DE"
  light-edge: "#7D8792"
  light-state-in-service: "#18713A"
  light-state-running: "#1D5FB8"
  light-state-warning: "#8A5300"
  light-state-error: "#B3261E"
  light-state-unknown: "#5F6975"
  dark-ground: "#121519"
  dark-panel: "#1A1E23"
  dark-band: "#050607"
  dark-band-ink: "#FFFFFF"
  dark-band-ink-2: "#A7B0B9"
  dark-band-edge: "#2F363D"
  dark-ink: "#E6EAEE"
  dark-ink-2: "#A3ADB7"
  dark-hairline: "#2C333A"
  dark-edge: "#69737E"
  dark-state-in-service: "#4CC37C"
  dark-state-running: "#78AEFF"
  dark-state-warning: "#E3A63C"
  dark-state-error: "#FF8A80"
  dark-state-unknown: "#9BA5AF"
typography:
  small-label: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "0.75rem", fontWeight: 400, lineHeight: 1.25 }
  label: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "0.8125rem", fontWeight: 600, lineHeight: 1.25 }
  body: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "0.875rem", fontWeight: 400, lineHeight: 1.4286 }
  title: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "1rem", fontWeight: 700, lineHeight: 1.25 }
  heading: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "1.1875rem", fontWeight: 700, lineHeight: 1.25 }
  section: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "1.4375rem", fontWeight: 700, lineHeight: 1.25 }
  display: { fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif", fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.25 }
  data: { fontFamily: "ui-monospace, \"Cascadia Mono\", Consolas, monospace", fontWeight: 400 }
spacing:
  space-1: "0.25rem"
  space-2: "0.5rem"
  space-3: "0.75rem"
  space-4: "1rem"
  space-5: "1.25rem"
  space-6: "1.5rem"
  space-8: "2rem"
  space-12: "3rem"
  row: "2.25rem"
  rail: "13rem"
  band-height: "3rem"
rounded:
  control: "3px"
  round: "999px"
# Owner-requested elevation/motion extensions; also supplied in the schema-v2 sidecar.
elevation:
  overlay-light: "0 8px 24px rgb(17 20 24 / 0.18), 0 2px 6px rgb(17 20 24 / 0.1)"
  overlay-dark: "0 8px 24px rgb(0 0 0 / 0.5), 0 2px 6px rgb(0 0 0 / 0.4)"
motion:
  fast: "150ms"
  state: "200ms"
  heartbeat-report: "600ms"
  event-arrival: "800ms"
  easing: "cubic-bezier(0.16, 1, 0.3, 1)"
  reduced: "0ms"
components:
  button: { backgroundColor: "{colors.light-panel}", textColor: "{colors.light-ink}", rounded: "{rounded.control}", height: "2rem", padding: "0 0.75rem" }
  selected: { backgroundColor: "{colors.light-ink}", textColor: "{colors.light-panel}" }
---

# Design System: SwarmDeck

## Overview

**Creative North Star: "The Fleet Service Board"**

The fleet is a transit system: controllers are lines, held leases are stops, and incidents are canonical event addresses. Ink carries identity and selection; colour carries state. The interface is a compact operating board with a persistent replay transport and explicit simulation provenance.

**Key Characteristics:**
- Flat panels and hairline rules.
- State words plus distinct geometric marks.
- Route strips join capacity and replay history.
- Readable names remain intact; opaque IDs are shortened.

## Colors

The palette is cool neutral paper and ink, with five state colours and a dark token remap. Frontmatter lists the exact implemented light and dark values.

Ink is the primary interaction colour: selected navigation and current attempt headings reverse ink and panel, with colour and background changing together. Ground, panel, hairline and control edge separate content without decorative accents. Green means in service/completed; blue means running; amber means warning; red means stopped/error; grey means unknown. A worker/usage disagreement is amber even when the worker's status is red. Focus and selection use ink, and the black band retains its own light text in both themes.

## Typography

The system sans stack supplies headings, prose, labels and controls. The seven fixed sizes and three weights are extracted above. The data stack is reserved for identifiers, event sequences, timestamps and code; numeric figures use tabular numerals. Prose is generally limited to 70ch. Readable IDs stay intact; only hexadecimal/UUID identifiers and long non-word opaque strings shorten.

## Layout

The shell starts with a 48 px black band that scrolls away. It holds the wordmark, mode plate, recorded-run selection and Glossary; a left rail sits beside the padded work column. The transport no longer occupies space above the work: a service dock sits at the bottom-right of the work column from 768 px, inset by space-4, and becomes a full-width bottom bar below that. The masthead and navigation do not stick to the viewport.

Overview puts attention before Line status in a two-to-one grid that stacks below 1100px. Line status draws every controller and worker (never a sub-agent) and its running count is taken from the same lines. Fleet uses repeatable controller furniture. Tasks groups one row per task with a side inspector, while Inbox has compact three-line message rows and a populated detail pane. Usage uses auto-fitting small multiples.

Below 768px navigation is a disclosure menu. The closed band keeps the menu, wordmark and mode plate on one row; recorded-run selection and Glossary are disclosed with the menu. Events and Tasks become stacked rows and the Events filters become a counted disclosure. The service dock collapses to 48 px plus the safe-area inset; expanding it reveals the route strip on its own row, then step/reset, time, speed and Keys, then the full caption. Dense event rows target the row token height; long summaries truncate until expanded. Task and Fleet inspectors become fixed modal sheets at their component breakpoints.

A ResizeObserver measures the dock throughout expansion and collapse. Its height plus space-4 supplies the work column's bottom padding and the root's bottom scroll padding. The measured --dock-height is a layout value, not a design token. A focused work-area control that falls behind an expanding dock scrolls into the cleared area. Inspectors layer at 30/40 above the dock's 20, and their existing modal inert walk includes the dock; the native glossary dialog uses the top layer. Spacing follows the extracted four-pixel rhythm.

## Elevation & Depth

The system is flat at rest. Panel/ground changes and hairline rules define ordinary sections; Overview and Tasks have no extra page frame. Overlay shadows are reserved for the service dock, popovers, glossary and inspector sheets. Their exact light and dark values are in elevation tokens and the sidecar.

State motion uses the routine durations and ease-out curve: meter fills scale, and the replay cursor changes left position. State-report motion also acknowledges real transport deliveries: a fresh In service machine gets one 600 ms ring sweep when its heartbeat timestamp changes; a new event row or attention item gets one 800 ms tint fade. The dock repeats the heartbeat report for the most recently delivered machine heartbeat. Durations are --duration-heartbeat and --duration-arrival; --arrival-highlight mixes the existing running colour at 12% with the panel, leaving the existing AA text colours untouched.

These reports are event-driven and non-looping. Transport reset/seek and source changes establish a new quiet baseline; initial loading never animates. Item tokens are consumed once so filtering or windowing cannot replay old feedback, and an unrelated clock render cannot cut an earned fade short. The freshness clock can remove a stale/offline mark but cannot trigger a sweep. Live freshness is 90 seconds; replay retains 30 seconds. Reduced motion removes both ring movement and row fades while keeping the static fresh mark and all status words. Decorative entrances, looping pulses, and timer-generated activity remain banned.

## Shapes

Panels, bands and tables are square. Controls have the control radius; machine bullets and route stops are round. State marks are an in-service disc, running triangle, warning diamond, error square, neutral ring and broken unknown ring. Each mark accompanies a word.

## Components

### Status label
A shared word, tone and SVG mark. Missing or unrecognised states read Unknown. Worker state can override idle/busy through effectiveStatus; a usage disagreement remains a separate warning.

### Machine bullet
An ink disc with the first letter of the machine name, or the digits of a trailing numeric segment, and the full machine name as its accessible name. The shipped machines read D, S, A and C. A matching name and ID is printed once.

### Slot strip
Held stops are filled and free stops hollow on a two-pixel route rule. Targets match replay stops, with a one-rem core. The running held/capacity figure remains visible; unknown capacity never invents free cells. Filled stops link to tasks.

### Meter
A thin track with an eighty-percent tick, numeric accessible range and a transform-scaled fill. Usage reads a percentage of window, rounded to at most two decimal places; generic progress retains its value/limit figure. High and limit-reached thresholds have words. Unknown values have no meter role or invented track.

### Route strip
The replay is a keyboard slider beside focusable incident stops. Nearby incidents cluster into a labelled list; ahead, passed and partly passed use hollow, filled and double-ring states. The current/next caption keeps its full accessible name and opens as a popover. Attempt history reuses the vertical stop grammar: current is reversed, expired/superseded headings struck through, and late telemetry says no authority.

### Service dock
A square band-material panel anchored to the work column's bottom-right, with the single overlay shadow and the dark band edge. It is 320 px wide and 40 px tall when collapsed on desktop; expanded width is at most 480 px and never wider than the work column minus the two space-4 insets. Below 768 px it is a full-width 48 px bottom bar plus the safe-area inset, expanding upward into a sheet capped at 60dvh with internal scrolling and safe-area padding. Phone details use natural block flow so their content contributes to the sheet height; intrinsic height and opacity use the existing motion tokens. It stays on screen and never drags or auto-hides.

Replay's collapsed row holds play/pause, #cursor / total, a severity mark with the count of upcoming incidents, and the expand chevron. Expanded content preserves one mounted ReplayControls and RouteStrip: slider, incident stops and clusters, step back/forward, reset, replay time, 1×/2×/5×, Keys and the full current/next caption. Popovers open above the dock. The existing single-key switch and coarse-pointer focus exception stay in force while collapsed; an inert dock does not handle shortcuts.

Live uses the same furniture: a Live pill with Connecting, Connected, Lagging or Not connected, a distinct state mark, and last-event age. The coloured marks sit on small panel-ground cells so the existing state palette retains contrast against the dark band. Expanded details give the event count, skipped-invalid count when present, the relay address via dev proxy, the one-second poll interval and Recorded runs. Connection-loss copy lives in the dock as an alert, with the compact state visible and its full explanation shown on expansion. Routed views retain their DCK-020 behaviour.

Collapsed is the default. The viewer's expanded/collapsed choice persists in guarded localStorage, with a collapsed fallback if storage is unavailable. The labelled Replay controls or Live connection region has a skip link after Skip to content. The chevron carries aria-expanded; Escape collapses and returns focus to it. Expansion uses the existing 200 ms height and 150 ms opacity tokens with ease-out, and reduced motion sets them to zero. Bottom clearance follows measured height throughout. No transport logic, view data, colours, tokens or dependencies are added.

### Inspector
A labelled side panel with heading focus, Close and Escape restoring its opener. Fleet and Tasks own their sheet breakpoints; below one the sheet is modal and the page behind it is inert. Fields are an explicit, ordered list with sentence-case labels, replay-relative times and opaque IDs shortened to eight characters with the full ID in the title. Event types read through the one shared humaniser. Approvals remain read-only.

### Attention item
A severity mark and word lead a sentence whose entity name is the link. Causes (exhausted or offline controllers and machines) rank above the task failures they explain, and failed tasks that share a reason are one item that links each task. The onset is the shared replay address, since #sequence plus relative time, with the accessible name Replay to event N. A #N that navigates to Events instead reads Show event N in Events. No separate Show action remains.

### Data table
Text columns and group headers align left; numeric columns align right. Headers sort Tasks. Task rows open their inspector while the title remains a keyboard link; nested entity links retain their destination. Filters show All and nonempty service-status groups. Unstarted work says Not started/No lease rather than unknown. Events uses its sequence as the replay action and its chevron or row to disclose payload; routine tiers have no repeated label, and commander is plain text.

### Empty state
A short teaching sentence explains what will appear and offers the relevant next action. No-match states name the query/filters and provide Clear. Genuinely unknown measurements retain unknown; not-applicable lifecycle values have explicit words.

### Glossary
A band trigger opens the existing labelled native dialog with Relay terms, Close/Escape, heading focus and focus return. Its keyboard events stay inside the dialog. It explains simulation versus recording without claiming recorded workers are real.

### First-run tour

Tour sits beside Glossary in the band and remains visible when the narrow menu is closed. It starts once per mode after a loaded source or a settled live honest state, waits for Glossary to close, and remembers Done or Skip in separate guarded viewer-storage keys. The six-step Reading the board tour explains the labelled recording; the five-step Watching your fleet tour uses only live targets and copy. Missing or hidden targets are skipped without adding data or opening a menu.

A fixed rectangle surrounds the target with space-2 clearance and the control radius. Its outer shadow mixes the existing band colour with transparency for the scrim; four transparent shields intercept outside clicks while the target remains usable. The non-modal sign plate uses band material, the overlay shadow, a small pointer, short title and body, tabular step counter, Back, Next/Done and Skip tour. Desktop placement flips above or beside the target and clamps to the viewport. Below 768 px the full-width inset plate sits above the measured service dock, with internal scrolling when needed.

Each step scrolls its target into view and focuses the labelled, described dialog. Tab stays within its controls; Escape and Skip return focus to the opener or Tour button. A polite region announces each step. Resize and scroll positioning coalesces in one animation frame; the spotlight uses the existing duration and ease-out tokens, and reduced motion removes its transition. No palette token, dependency or separate tutorial mode was added.

### Controls and navigation
Buttons, fields and filter chips share the control radius, ink focus ring and state transitions. Hover strengthens the boundary; selection reverses ink and panel. Disabled controls lose active contrast. Message selection populates detail by default, and Events filters disclose on narrow screens.

### Fleet connections

Overview places a compact inline SVG after Needs attention and Line status. The relay sits at the centre; machine IDs sort into an evenly spaced ring with the shared machine bullets. Small satellites represent controllers only. Both machine and satellite nodes have keyboard links to their machine in Fleet; the adjacent list supplies full names and state words.

Solid edges mean In service. A dashed edge labelled Stale (Offline) means a machine's effective heartbeat status has expired while its recorded status remains online; Unknown also uses dashes and its own word. An explicitly offline machine has a broken edge. This distinction preserves the status selectors' freshness clock in live and replay. The fixed viewBox scales to the work column without a minimum width; text wraps outside the diagram.

The existing HeartbeatMark's native animation-start event triggers one edge report toward the relay, using the heartbeat duration and ease-out tokens. Initial load, seeks, stale/offline status and reduced motion do not produce edge reports. No timer or independent event interpretation drives the map. Empty fleets render no section. This adds no task or lease graph.

## Do's and Don'ts

### Do:
- **Do** use state words with colour and shape.
- **Do** link an entity by its own name and seek by canonical event sequence.
- **Do** keep unknown measurements distinct from not-applicable values.
- **Do** use the shared effective status and percentage formatter.

### Don't:
- **Don't** add hero metric tiles, eyebrows or section numbers.
- **Don't** use monospace for prose or labels, emoji icons or pulsing dots.
- **Don't** print identical names and IDs twice or invent unknown usage as zero.
- **Don't** add decorative colour, shadows or entrance animations.
