---
version: 1
slug: "src-app-features-inbox-inbox-ts"
primary_target: "src/app/features/inbox/inbox.ts"
related_targets: []
---

# Surface: Inbox

Mode: Operate. Target `src/app/features/inbox/inbox.ts`. It inherits the world from the shell brief. The structure was shaped directly, without a surface roll.

## Job

Answer "what did the fleet tell the commander, what did it ask, and is anything still unanswered or unacknowledged".

## Structure

- **Tabs** (a standard tablist): All, Questions, Unacknowledged, each with a count.
- **List (left, 420 px):** one row per message, showing:
  - the type tag (WORK, QUESTION or STATUS; QUESTION in amber when unacked)
  - sender, then an arrow, then the recipient (machine bullet where relevant)
  - the summary, cut to 2 lines
  - the task or boardRef link
  - the ack state: "Acked by commander · #92" or "Awaiting ack"
  - `#seq` and time

  Newest is at the bottom. A "Follow new messages" toggle keeps the tail in view; it replaces the old auto-scroll pause.
- **Detail (right):** the full message, its correlation, the ack event and a link to the task.
  - The Reply and Acknowledge actions are specified for live mode only and are not rendered while replaying.

## States

- **Empty:** "No messages yet. Controllers report here when they pick up work or need an answer."
- **Unacknowledged tab when empty:** "Every message has been acknowledged."

## Data

`messageReceipts()` and `state.messages` and `state.acknowledgements`. Ack forms accepted per the DCK-006 drift decision: a commander ack with no context, or with commander/commander context.
