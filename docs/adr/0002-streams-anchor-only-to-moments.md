---
status: accepted
---

# Streams anchor only to Moments

Each Endpoint of a Stream is set by a Moment or by a Length. A Year typed into the Stream editor becomes a new Moment for that Stream, and a Stream never anchors to another Stream or to another Stream's Length. This keeps a two-layer graph (Moments, then Streams) with no cycles: moving a Moment moves exactly the Streams tied to it, and deleting a Stream never moves another. The cost is more Moments per Scenario, most used by one Stream. We accept it because a Year worth anchoring to usually has a name in the user's head, and sharing a Moment stays a deliberate choice: two Streams that start in the same Year by coincidence don't move together.

The code still allows a plain Year as an Anchor; it will follow.

## Examples

- "We sell the Cleveland land in 2032." The typed 2032 becomes the Moment "Sell Cleveland land", which the user can rename, share or move later ([use case 3](../design/anchoring-streams.md#3-one-off-sale)).
- "We keep our current house until we move into the duplex." Both Streams link to the Moment "Move into duplex", not to each other, so deleting either Stream leaves the other where it was ([use case 5](../design/anchoring-streams.md#5-lifestyle-phases-in-sequence)).
- "Bob will need 3 Years in a nursing home at the end of his life. Until then, our current lifestyle continues." The lifestyle can't stop at the far end of the nursing home's Length, so that point becomes the Moment "Move to nursing home" ([use case 7](../design/anchoring-streams.md#7-current-lifestyle-until-the-nursing-home)).

## Considered options

- **A Year or a Moment as an Anchor** (the earlier model): two kinds of Anchor, and a Year can't be named, shared or moved.
- **Anchoring a Stream to another Stream's Endpoint** ("current living stops when duplex living starts"): brings back cycles, complicates Groups, and lets deleting one Stream silently move others. A shared Moment does the same job.
- **A Length that other Streams can anchor to**: a Length is a fact about one Stream ("3 Years in a nursing home"), not a life event. When another Stream needs that point, the editor turns the Length into a Moment.
