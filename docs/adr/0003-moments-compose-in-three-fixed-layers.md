---
status: accepted
---

# Moments compose in three fixed layers

A Moment is a Simple Moment (the user sets its Year), a Compared Moment (the earliest or latest of two or more Simple Moments), or an Offset Moment (N Years before or after one Simple or Compared Moment). Nothing takes an Offset Moment as its input, so Moments resolve in three passes (Simple, then Compared, then Offset) and can never form a cycle. The layers still cover what users describe, such as "we move into a nursing home 2 Years before the last of us dies", while a pair of Moments defined from each other ("Mortgage paid off is 3 Years before Retire"; "Retire is the latest of Bob turns 65 and Mortgage paid off") is refused. Project scheduling tools make the same choice: one point plus a lag, not a formula language.

## Examples

- "The survivor keeps the larger benefit." "First Person dies" is a Compared Moment, the earliest of "Alice dies" and "Bob dies" ([use case 2](../design/anchoring-streams.md#2-survivor-benefit)).
- "Whichever of us dies last will spend their last 3 Years in a nursing home." "Move to nursing home" is 2 Years before "Last Person dies": an Offset Moment of a Compared Moment, the reason for the third layer ([use case 7b](../design/anchoring-streams.md#7b-the-nursing-home-for-whoever-dies-last)).
- "Mortgage paid off is 3 Years before Retire", then "Retire is the latest of Bob turns 65 and Mortgage paid off." Refused: a Compared Moment can't take an Offset Moment ([use case 12](../design/anchoring-streams.md#12-two-moments-defined-from-each-other)).
- "We replace the car every 8 Years." Not supported by chaining "8 Years after" Moments; still open ([use case 19](../design/anchoring-streams.md#19-a-cost-that-recurs)).

## Considered options

- **Offsets of Simple Moments only** (the earlier rule): "2 Years before the last of us dies" needed one Branch per order of deaths, and a Branch silently stops matching its name if the user flips the order.
- **General nesting**, any Calculated Moment as the input of any other: makes cycles possible, and no use case needs more than three layers.
- **A formula grammar** (`X + Y`, `max(...)` of anything): far more expressive than the use cases need, with a deep dependency graph.
- **A Calculated Anchor**, an offset stored on the Stream's Endpoint: offsets belong with Moments, where they can be named and shared.

## Consequences

A recurring cost ("replace the car every 8 Years") can't be built by chaining Offset Moments. If it's needed, it should be a property of the Stream.
