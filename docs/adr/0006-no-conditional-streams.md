---
status: accepted
---

# No conditional Streams

A Stream can't depend on which of two Moments comes first ("if Grandma dies before Alice, we inherit"). The user makes one Scenario per order with Branch (ADR-0001). Many order-dependent cases need no condition at all: a Compared Moment follows whoever dies first or last (ADR-0003), and a Stream that stops before it starts is empty (ADR-0005). Conditions would add a rule language to Streams for the few cases left.

## Considered options

- **Conditional Streams**, paying only when Moments fall in a given order: the use cases so far are covered by Branch, Compared Moments and empty Streams.
