---
status: accepted
---

# A Stream that stops before it starts is empty, not invalid

When a Stream's stop resolves to a Year before its start, the Stream adds nothing to the Balance and isn't flagged. Users set this up on purpose: a survivor benefit that starts after Bob dies and stops through Alice dies should pay nothing if Alice dies first, and Streams between two deaths in the same Year should simply vanish. We accept that a Moment moved by mistake is no longer flagged.

The code still marks these as Invalid Streams; it will follow.

## Considered options

- **Flag it as an Invalid Stream** (the earlier model): warns on every deliberate case.
- **An opt-in "may be empty" on each Stream**: keeps the warning for mistakes, but adds a setting the user has to remember on every Stream that depends on the order of Moments.

## Consequences

Don't add a warning back without revisiting this decision. Revisit it if Moments moved by mistake cause wrong plans that nobody notices.
