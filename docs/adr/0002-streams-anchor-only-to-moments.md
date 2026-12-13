---
status: accepted
---

# Streams anchor only to Moments

Each Endpoint of a Stream is set by a Moment or by a Length. A Year typed into the Stream editor becomes a new Moment for that Stream, and a Stream never anchors to another Stream or to another Stream's Length. This keeps a two-layer graph (Moments, then Streams) with no cycles: moving a Moment moves exactly the Streams tied to it, and deleting a Stream never moves another. The cost is more Moments per Scenario, most used by one Stream. We accept it because a Year worth anchoring to usually has a name in the user's head, and sharing a Moment stays a deliberate choice: two Streams that start in the same Year by coincidence don't move together.

The code still allows a plain Year as an Anchor; it will follow.

## Considered options

- **A Year or a Moment as an Anchor** (the earlier model): two kinds of Anchor, and a Year can't be named, shared or moved.
- **Anchoring a Stream to another Stream's Endpoint** ("current living stops when duplex living starts"): brings back cycles, complicates Groups, and lets deleting one Stream silently move others. A shared Moment does the same job.
- **A Length that other Streams can anchor to**: a Length is a fact about one Stream ("3 Years in a nursing home"), not a life event. When another Stream needs that point, the editor turns the Length into a Moment.
