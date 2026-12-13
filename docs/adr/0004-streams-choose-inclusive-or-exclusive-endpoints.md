---
status: accepted
---

# Each Stream decides whether its Endpoints are inclusive or exclusive of their Moment

Each Endpoint set by a Moment says whether the Stream includes that Moment's Year: a start is **at** the Moment (inclusive) or **after** it (exclusive), and a stop is **through** the Moment (inclusive) or **until** it (exclusive). The choice is stored on the Stream, so when one Stream hands over to another at a shared Moment ("we keep our current house until we move into the duplex"), the handover Year counts once, without an extra Moment for each handover, and two Streams at the same Moment can differ. It matches how users talk: "until we move", "after Bob dies". The editor picks a default: the first Stream linked to a Moment is inclusive, and a later Stream on the opposite side is exclusive.

The code still always includes a stop's own Year; it will follow.

## Examples

- "We keep our current house, then move into the duplex." Duplex living is at "Move into duplex" (2031); Current living runs until it. 2031 counts once, as Duplex living ([use case 5](../design/anchoring-streams.md#5-lifestyle-phases-in-sequence)).
- "After the first of us dies, household costs drop." Together runs through "First Person dies"; Solo living starts after it. The Year of the first death counts once, as Together ([use case 11](../design/anchoring-streams.md#11-living-alone-after-the-first-death)).
- "My salary pays through the Year I retire, and the pension starts that same Year." The salary runs through "Retire" and the user sets the pension to at "Retire", so that Year is in both Streams, as meant.
- "Home nursing from 2033, then a nursing home until Bob dies." See the handover rule under Consequences ([use case 6](../design/anchoring-streams.md#6-home-nurse-then-nursing-home)).

## Considered options

- **Always inclusive, with a "1 Year before" Moment for each handover** (the earlier model): a Moment only one Stream uses for every handover, and none at all at a Compared Moment under the earlier layer rule.
- **A side on the Moment**, marking it as a beginning or an ending that every linked Stream follows: a Moment like "Retire" has no side everyone agrees on, Calculated Moments would need one too, and a Stream's meaning would hide on the Moment. It survives as the editor's default.
- **A 0-or-1 Year offset on the Endpoint**: invites "why not 2?", which belongs to Offset Moments.

## Consequences

A Length counts from the resolved Year: a Length of 3 starting after a Moment in 2030 covers 2031 to 2033.

At a handover, the shared Moment's Year goes by default to the Stream that linked to it first. In use case 6, home nursing creates "Bob moves to nursing home" (say 2040) and runs through it; the nursing home, linked second, defaults to after it. So 2040 counts as home nursing. To count 2040 as the nursing home instead, the user changes both Streams: home nursing to until, and the nursing home to at. Changing only one Stream leaves 2040 in neither Stream (until and after) or in both (through and at).
