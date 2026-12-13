---
status: accepted
---

# Each Stream decides whether its Endpoints are inclusive or exclusive of their Moment

Each Endpoint set by a Moment says whether the Stream includes that Moment's Year: a start is **at** the Moment (inclusive) or **after** it (exclusive), and a stop is **through** the Moment (inclusive) or **until** it (exclusive). The choice is stored on the Stream, so when one Stream hands over to another at a shared Moment ("we keep our current house until we move into the duplex"), the handover Year counts once, without an extra Moment for each handover, and two Streams at the same Moment can differ. It matches how users talk: "until we move", "after Bob dies". The editor picks a default: the first Stream linked to a Moment is inclusive, and a later Stream on the opposite side is exclusive.

The code still always includes a stop's own Year; it will follow.

## Considered options

- **Always inclusive, with a "1 Year before" Moment for each handover** (the earlier model): a Moment only one Stream uses for every handover, and none at all at a Compared Moment under the earlier layer rule.
- **A side on the Moment**, marking it as a beginning or an ending that every linked Stream follows: a Moment like "Retire" has no side everyone agrees on, Calculated Moments would need one too, and a Stream's meaning would hide on the Moment. It survives as the editor's default.
- **A 0-or-1 Year offset on the Endpoint**: invites "why not 2?", which belongs to Offset Moments.

## Consequences

A Length counts from the resolved Year: a Length of 3 starting after a Moment in 2030 covers 2031 to 2033. Whichever Stream links to a shared Moment first keeps its Year by default, so the user may need to flip both Streams to move it.
