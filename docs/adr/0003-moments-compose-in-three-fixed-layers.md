---
status: accepted
---

# Moments compose in three fixed layers

A Moment is a Simple Moment (the user sets its Year), a Compared Moment (the earliest or latest of two or more Simple Moments), or an Offset Moment (N Years before or after one Simple or Compared Moment). Nothing takes an Offset Moment as its input, so Moments resolve in three passes (Simple, then Compared, then Offset) and can never form a cycle. The layers still cover what users describe, such as "we move into a nursing home 2 Years before the last of us dies", while a pair of Moments defined from each other ("Mortgage paid off is 3 Years before Retire"; "Retire is the latest of Bob turns 65 and Mortgage paid off") is refused. Project scheduling tools make the same choice: one point plus a lag, not a formula language.

## Considered options

- **Offsets of Simple Moments only** (the earlier rule): "2 Years before the last of us dies" needed one Branch per order of deaths, and a Branch silently stops matching its name if the user flips the order.
- **General nesting**, any Calculated Moment as the input of any other: makes cycles possible, and no use case needs more than three layers.
- **A formula grammar** (`X + Y`, `max(...)` of anything): far more expressive than the use cases need, with a deep dependency graph.
- **A Calculated Anchor**, an offset stored on the Stream's Endpoint: offsets belong with Moments, where they can be named and shared.

## Consequences

A recurring cost ("replace the car every 8 Years") can't be built by chaining Offset Moments. If it's needed, it should be a property of the Stream.
