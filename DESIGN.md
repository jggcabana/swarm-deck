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

The shell uses a persistent black band, replay transport, left navigation rail and padded work column. Overview puts attention before Line status in a two-to-one grid that stacks below 1100px. Line status draws every controller and worker (never a sub-agent) and its running count is taken from the same lines. Fleet uses repeatable controller furniture. Tasks groups one row per task with a side inspector, while Inbox has compact three-line message rows and a populated detail pane. Usage uses auto-fitting small multiples.

Below 768px navigation is a menu, the transport buttons, position, time, speed and Keys share one row, and the incident caption becomes a single-line tappable disclosure. Events and Tasks become stacked rows and the Events filters become a counted disclosure. The root's scroll padding follows the measured masthead, so focused controls never sit under it. Dense event rows target the row token height; long summaries truncate until expanded. Task and Fleet inspectors become fixed modal sheets at their component breakpoints. Spacing follows the extracted four-pixel rhythm.

## Elevation & Depth

The system is flat at rest. Panel/ground changes and hairline rules define ordinary sections; Overview and Tasks have no extra page frame. Overlay shadows are reserved for popovers, glossary and inspector sheets. Their exact light and dark values are in elevation tokens and the sidecar.

State motion uses the extracted durations and ease-out curve: meter fills scale, and the replay cursor changes left position. Reduced motion sets both durations to zero. There are no page entrance sequences.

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

### Service dock (planned: DCK-021; this entry is rewritten from the build when it ships)
The replay transport and the live connection status leave the masthead for a band-material dock fixed to the bottom edge: bottom-right of the work column on desktop, a full-width bottom bar on phones. Collapsed is one 40 px row (48 px on phones): primary control, position or last event, next-stop mark and expand chevron. Expanded holds the route strip, step, reset, speed, Keys and the caption. Live mode shows the Live pill, connection state and "last event Ns ago" instead of the transport. The work column's bottom padding and scroll padding follow the dock's measured height, so the dock never covers content. Specification: `.impeccable/surfaces/src-app-app-html.md`, under "The service dock".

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

### Controls and navigation
Buttons, fields and filter chips share the control radius, ink focus ring and state transitions. Hover strengthens the boundary; selection reverses ink and panel. Disabled controls lose active contrast. Message selection populates detail by default, and Events filters disclose on narrow screens.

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
