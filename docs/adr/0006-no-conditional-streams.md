---
status: accepted
---

# No conditional Streams

A Stream can't depend on which of two Moments comes first ("if Grandma dies before Alice, we inherit"). The user makes one Scenario per order with Branch (ADR-0001). Many order-dependent cases need no condition at all: a Compared Moment follows whoever dies first or last (ADR-0003), and a Stream that stops before it starts is empty (ADR-0005). Conditions would add a rule language to Streams for the few cases left.

## Examples

- "If Alice's Grandma dies before Alice, we get a large inheritance. If Alice dies first, we get nothing." One Scenario per order, made with Branch ([use case 9 in #28](https://github.com/natomato/money-minder/issues/28)).
- "Whichever of us dies last will spend their last 3 Years in a nursing home." No condition needed: a Compared Moment follows whoever dies last ([use case 7b in #28](https://github.com/natomato/money-minder/issues/28)).
- "When Bob dies, Alice gets his benefit instead of her own." No condition needed: if Alice dies first, the Survivor Benefit is empty ([use case 17 in #28](https://github.com/natomato/money-minder/issues/28)).

## Considered options

- **Conditional Streams**, paying only when Moments fall in a given order: the use cases so far are covered by Branch, Compared Moments and empty Streams.
