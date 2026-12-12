# Anchoring and composing Streams

A working record of how a Stream's start and stop are fixed to the timeline, how Moments relate to each other, and how Streams might later be composed. It collects the decisions made so far, the questions still open, and a library of use cases showing how users think about Streams. Add a use case whenever a new one turns up; test each proposal against the whole library.

This doc describes the **target model**, not the current code. Where the two differ (for example, the code and `GLOSSARY.md` still allow a Year as an Anchor), the doc is ahead and the code will follow. Otherwise, vocabulary follows `GLOSSARY.md`. Use cases marked **(Sheet)** come from the original planning spreadsheet; the names and amounts have been changed.

## Where we've landed

| Decision                                                                                                                                                   | Why                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A Stream runs **between two Moments**, or from **one Moment for a Length**. Length can replace the start or the stop, never both.                          | It matches how users describe Streams: "from retirement until Bob dies", "the last 3 Years before Bob dies".                                                                                                                                                                                                                      |
| **Anchors are always Moments.** A Stream that starts or stops in a plain Year gets a Moment for that Year, which the user can label (e.g. "Move to Ohio"). | One kind of Anchor instead of two. A Year that matters enough to anchor a Stream usually has a name in the user's head.                                                                                                                                                                                                           |
| When the Stream editor gets a Year, it **creates a new Moment for that Stream**, unless the user picks an existing Moment.                                 | Two Streams that start in the same Year by coincidence shouldn't move together. Sharing a Moment is always deliberate.                                                                                                                                                                                                            |
| **Calculated Moment** stays as the term. Its kinds: **earliest of**, **latest of**, and **N Years before/after** one Moment.                               | A calculated value is something you don't type into; spreadsheet users know this. "Formula" styling (e.g. ƒx, the rule shown next to the Year) is a UX decision for later.                                                                                                                                                        |
| **No general nesting.** A Calculated Moment's inputs are simple Moments.                                                                                   | Nesting makes cycles possible (see use case 12), and the use cases so far don't justify the extra code.                                                                                                                                                                                                                           |
| **Length is not a Moment.**                                                                                                                                | Length is a fact about one Stream ("3 Years in a nursing home"), not a life event others should anchor to. It's measured from the Stream's other side after every Moment is resolved, so it never nests. It also avoids the off-by-one an offset causes: Length 3 covers 3 Years, whereas "3 Years before" starts a Year earlier. |
| **Moments are the only shared points.** Streams never anchor to other Streams.                                                                             | It keeps a two-layer graph (Moments, then Streams): no cycles, and Branch, deleting and future grouping stay simple.                                                                                                                                                                                                              |
| End-cap drawing (e.g. a square block for a Stream anchored to a plain Year) is **decided later**.                                                          | It's a UX decision and doesn't affect the model.                                                                                                                                                                                                                                                                                  |

**Prior art.** Project scheduling (Gantt charts, MS Project, the critical path method) solved the same problem: Task ≈ Stream, Milestone ≈ Moment, Duration ≈ Length, dependency with lag ≈ "N Years after", and summary task ≈ a group of Streams. Two lessons carry over: use fixed-shape dependencies (one point plus a lag), not a general formula language; and get composition from grouping, not from smarter Anchors.

## Open questions

1. **Handover Year.** When one Stream stops at the Moment the next one starts at, both count in that Year, because a stop includes its own Year. Should a Stream be able to stop "the Year before" a Moment? Use cases 5, 6, 7 and 11 all need this, so it's the most pressing question.
2. **Offsets from a Calculated Moment.** "2 Years before Last Person dies" uses a Calculated Moment as its input, which is nesting. A fixed-layers rule would allow it without cycles: simple, then earliest/latest of simple Moments, then N Years before/after either of those, then clipping to timeline. Use cases 4 and 7 need this. Undecided.
3. **Deleting a Moment that Streams are anchored to.** Refuse and list the Streams? Split it into a new Moment per Stream? The old plan (turn the Anchor into a Year) no longer applies.
4. **A Moment created for one Stream that's no longer used.** Keep it like any other Moment, or remove it automatically?
5. **A single name for "the start or the stop".** "End" and "start or stop" were both unsatisfying. "Endpoint" was suggested, but a Length isn't intuitively an endpoint.
6. **Amounts that depend on which Moment comes first** (use case 9). Out of scope for now; Branch covers it.
7. **A timeline that ends at a Moment** (use case 14).
8. **Amounts linked between Streams** (use case 17). Two Streams that must always carry the same amount have to be kept in sync by hand.

## Use case library

Each entry gives what the user says, how it maps to the current model, and what pressure it puts on the design.

### 1. Pension until death (Sheet)

"Alice's pension pays from now until Alice dies."

- Start: a Moment at the first Year of the timeline. Stop: "Alice dies".
- Pressure: none. The basic case.

### 2. Survivor benefit (Sheet)

"The survivor keeps the larger benefit. Bob's is larger, so if Bob dies first, Alice's own Social Security stops and she receives his instead."

Two Income Streams, one per person:

- Alice's Social Security stops at "First Person dies" = earliest of (Alice dies, Bob dies).
- Bob's Social Security stops at "Last Person dies" = latest of (Alice dies, Bob dies).
- Pressure: this is why earliest of and latest of exist. Both use simple inputs, so no nesting.

### 3. One-off sale (Sheet)

"We sell the Cleveland land in 2032 for $150k."

- Income, start "Sell Cleveland land" (a simple Moment, 2032), Length 1.
- Pressure: a Year becomes a labeled Moment, and that label is meaningful.

### 4. Life insurance payout (Sheet)

"The payout arrives the Year after the first of us dies."

- Start: "1 Year after First Person dies". Length 1.
- Pressure: an offset from a Calculated Moment (open question 2). The Sheet computed `min(AlicePasses, BobPasses) + 1`.

### 5. Lifestyle phases in sequence (Sheet)

"We keep our current house, then move into the duplex."

- Simple Moment: "Move into duplex"
- Expense stream: "Current living", stops the year before "Move into duplex".
- Expense stream: "Duplex living", starts at "Move into duplex".
- Pressure: handover (open question 1). Here the shared Moment chains them together, but it needs an offset for "the Year before".

### 6. Home nurse, then nursing home (Sheet)

"Home nursing from 2033, then a nursing home until Bob dies."

- "Bob moves to nursing home" (simple Moment). Home nursing: Year 2033 until the Year before the move. Nursing home: from the move until "Bob dies".
- Pressure: handover again (open question 1).

### 7. Current lifestyle until the nursing home (conversation)

"Our current lifestyle continues until the move into the nursing home, which is 3 Years before the last of us dies."

- "Move to nursing home" = 2 Years before "Last Person dies" (2, not 3, because Length 3 covers the stop Year plus 2). Nursing home: from the move to "Last Person dies". Current lifestyle: from now to the Year before the move.
- Pressure: open questions 1 and 2 together. Promoting the Length to a Moment is something the editor should do for the user (e.g. "Make this start a Moment"), so the user never does the off-by-one.

### 8. The last N Years of life, not before today (Sheet)

"Bob's nursing home covers his last 11 Years, but can't start before this Year."

- Start: Length 11. Stop: "Bob dies". The Chart clips the Stream to the timeline, which matches the Sheet's `max(BobPasses − Years + 1, CurrentYear)`.
- Pressure: Length counted back from the stop. Clipping already handles "not before today".

### 9. A payout that depends on who dies first (Sheet)

"If Alice dies first, Bob gets the large policy. If Bob dies first, Alice gets the small one."

- Not modeled: the amount depends on the order of Moments. Workaround: one Scenario per order (Branch).
- Pressure: conditional Streams. Out of scope (open question 6).

### 10. A benefit that offsets a cost (Sheet)

"Long-term care insurance pays part of the nursing home cost."

- An Income anchored to the same Moments as the nursing home Expense. The Sheet stored it as a negative expense; the glossary says it's an Income.
- Pressure: shows why shared Moments matter, since both Streams must move together. It's also a candidate for future grouping ("Nursing home, net of insurance").

### 11. Living alone after the first death (Sheet)

"After the first of us dies, household costs drop by about $25k a Year."

- A cheaper "Solo living" Expense from "First Person dies" to "Last Person dies", and the "Together" Expense stops at "First Person dies".
- Pressure: handover at a Calculated Moment (open question 1), plus a natural group: "Living expenses" made of Together, then Solo.

### 12. Two Moments defined from each other (conversation)

"Mortgage paid off is 3 Years before Retire." Later: "Retire is the latest of Bob turns 65 and Mortgage paid off."

- Refused: the second definition uses a Calculated Moment as its input, so with nesting it would form a cycle.
- Pressure: this is why there's no general nesting. Users don't think of a relationship between two Moments as having a direction, and a cycle is usually an attempt to flip it. Use case 13 is the most common form.

### 13. Changing which date is the known fact (conversation)

"Pension starts 1 Year after Retire." Later, the pension letter says 2037, and the user wants Retire to be "1 Year before Pension starts".

- The editor could offer to flip the relationship instead of refusing it: make Pension starts a simple Moment (2037) and Retire "1 Year before Pension starts".

### 14. The plan ends at the last death (Sheet)

"The Balance stops mattering after the last of us dies."

- The Sheet zeroes the Balance after `FinalYear = max(AlicePasses, BobPasses)`. Today a Scenario's last Year is a plain Year.
- Pressure: a timeline that ends at a Moment (open question 7).

### 15. Worst and average cases (Sheet)

"Worst case, Alice's pension stops this Year and Bob lives to 99. Average case, Alice lives to 90 and Bob to 87."

- One Scenario per case (Branch), which differ mainly in the Years of the death Moments.
- Pressure: Moments carry most of the difference between Scenarios, which supports keeping Streams anchored to Moments.

### 16. A loan repaid over a number of Years (Sheet)

"The buyer pays us monthly for 7 Years from 2025."

- Start "Cleveland sale" (2025), Length 7.
- Pressure: the Sheet itself computed the stop as `start + 7`, which covers 8 Years, while other rows used `start + Years − 1`. The off-by-one confused even the Sheet's author, which is why Length is defined as counting the first Year.

### 17. Survivor benefit as its own Stream (Sheet)

The same situation as use case 2, modeled with three Income Streams so the survivor benefit is visible on the Chart:

- Alice's Social Security stops at "First Person dies".
- Bob's Social Security stops at "Bob dies".
- Alice's Survivor Benefit starts at "Bob dies" and stops at "Alice dies". If Alice dies first, it covers no Years and contributes nothing.
- Pressure: the Survivor Benefit has the same amount as Bob's Social Security, and the user must keep the two in sync by hand (open question 8). A candidate for linked amounts or future grouping.

## Rejected alternatives

- **"Endpoint" as the name for a start or stop:** a Length isn't intuitively an endpoint.
- **A general formula grammar** for Anchors and Moments (e.g. `X + Y`, `max(...)` of anything): too much expressiveness for the use cases, and it makes the dependency graph deep. Project scheduling tools avoid it for the same reason.
- **Anchoring a Stream to another Stream's start or stop** (use cases 5 and 7): it brings back cycles, makes grouping harder, and lets deleting one Stream silently move others. Use a shared Moment instead.
- **Calculated Anchor** (an Anchor computed from a Moment ± N Years): replaced by "N Years before/after" as a kind of Calculated Moment, so offsets live with Moments and Anchors stay simple.
