---
status: accepted
---

# No conditional Streams

A Stream can't depend on which of two Moments comes first ("if Grandma dies before Alice, we inherit"). The user makes one Scenario per order with Branch (ADR-0001). Many order-dependent cases need no condition at all: a Compared Moment follows whoever dies first or last (ADR-0003), and a Stream that stops before it starts is empty (ADR-0005). Conditions would add a rule language to Streams for the few cases left.

## Examples

- "If Alice's Grandma dies before Alice, we get a large inheritance. If Alice dies first, we get nothing." One Scenario per order, made with Branch ([use case 9](../design/anchoring-streams.md#9-conditional-streams)).
- "Whichever of us dies last will spend their last 3 Years in a nursing home." No condition needed: a Compared Moment follows whoever dies last ([use case 7b](../design/anchoring-streams.md#7b-the-nursing-home-for-whoever-dies-last)).
- "When Bob dies, Alice gets his benefit instead of her own." No condition needed: if Alice dies first, the Survivor Benefit is empty ([use case 17](../design/anchoring-streams.md#17-survivor-benefit-as-its-own-stream)).

## Considered options

- **Conditional Streams**, paying only when Moments fall in a given order: the use cases so far are covered by Branch, Compared Moments and empty Streams.
