---
status: accepted
---

# A Stream that stops before it starts is empty, not invalid

When a Stream's stop resolves to a Year before its start, the Stream adds nothing to the Balance and isn't flagged. Users set this up on purpose: a survivor benefit that starts after Bob dies and stops through Alice dies should pay nothing if Alice dies first, and Streams between two deaths in the same Year should simply vanish. We accept that a Moment moved by mistake is no longer flagged.

The code still marks these as Invalid Streams; it will follow.

## Examples

- "When Bob dies, Alice gets his benefit instead of her own." The Survivor Benefit starts after "Bob dies" and runs through "Alice dies". If Alice dies first, it's empty, which is right: she never receives it ([use case 17](../design/anchoring-streams.md#17-survivor-benefit-as-its-own-stream)).
- "What if we both die in 2041?" Solo living and the Survivor Benefit start after 2041 and stop through 2041, so they're empty, with no warning ([use case 22](../design/anchoring-streams.md#22-both-die-in-the-same-year)).

## Considered options

- **Flag it as an Invalid Stream** (the earlier model): warns on every deliberate case.
- **An opt-in "may be empty" on each Stream**: keeps the warning for mistakes, but adds a setting the user has to remember on every Stream that depends on the order of Moments.

## Consequences

Don't add a warning back without revisiting this decision. Revisit it if Moments moved by mistake cause wrong plans that nobody notices.
