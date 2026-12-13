# Anchoring and composing Streams

How a Stream's Endpoints are fixed to the timeline, how Moments relate to each other, and how Streams might later be composed. Vocabulary follows `GLOSSARY.md`.

This doc describes the **target model**. The code is behind: it still allows a Year as an Anchor, always includes a stop's own Year, and marks Invalid Streams. "The Sheet" is the original planning spreadsheet; names and amounts from it have been changed.

**Changing a decision.** Decisions have IDs ([D1](#d1-anchors-are-always-moments), [D2](#d2-a-typed-year-creates-a-moment-for-that-stream), …), and each use case lists the decisions it relies on. To change one:

1. Add or update the use case that shows why.
2. Search for the decision's ID and check every use case that relies on it.
3. Edit the decision. If it's replaced, move the old version to [Rejected alternatives](#rejected-alternatives).
4. Add a line to the [Change log](#change-log).

## Decisions at a glance

| ID                                                              | Decision                                                                  | Use cases                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Moments**                                                     |                                                                           |                                                                                                                                                                                                                                                                                                                                                                              |
| [D1](#d1-anchors-are-always-moments)                            | Anchors are always Moments.                                               | [3](#3-one-off-sale), [16](#16-a-loan-repaid-over-a-number-of-years)                                                                                                                                                                                                                                                                                                         |
| [D2](#d2-a-typed-year-creates-a-moment-for-that-stream)         | A typed Year creates a Moment for that Stream.                            | [3](#3-one-off-sale), [21](#21-comparing-two-branches), [23](#23-dropping-a-moments-original-stream-then-the-rest)                                                                                                                                                                                                                                                           |
| [D3](#d3-three-kinds-of-moment-in-three-layers)                 | Three kinds of Moment: Simple, Compared, Offset, in three layers.         | [2](#2-survivor-benefit), [4](#4-life-insurance-payout), [7](#7-current-lifestyle-until-the-nursing-home), [7b](#7b-the-nursing-home-for-whoever-dies-last), [11](#11-living-alone-after-the-first-death), [12](#12-two-moments-defined-from-each-other), [13](#13-changing-which-year-is-the-known-fact), [18](#18-a-moment-at-a-persons-age), [19](#19-a-cost-that-recurs) |
| [D4](#d4-moments-are-the-only-shared-points)                    | Moments are the only shared points; Streams never anchor to Streams.      | [5](#5-lifestyle-phases-in-sequence), [7](#7-current-lifestyle-until-the-nursing-home), [10](#10-a-benefit-that-offsets-a-cost)                                                                                                                                                                                                                                              |
| [D5](#d5-deleting-a-moment-in-use-is-refused)                   | Deleting a Moment in use is refused, with a list of what uses it.         | [20](#20-deleting-a-moment-many-streams-share)                                                                                                                                                                                                                                                                                                                               |
| [D6](#d6-a-moment-goes-with-the-last-stream-that-uses-it)       | A Moment created for a Stream goes with the last Stream that uses it.     | [3](#3-one-off-sale), [23](#23-dropping-a-moments-original-stream-then-the-rest)                                                                                                                                                                                                                                                                                             |
| **Streams**                                                     |                                                                           |                                                                                                                                                                                                                                                                                                                                                                              |
| [D7](#d7-a-stream-has-two-endpoints)                            | A Stream has two Endpoints: two Anchors, or one Anchor and a Length.      | [1](#1-pension-until-death), [7](#7-current-lifestyle-until-the-nursing-home), [8](#8-the-last-n-years-of-life-not-before-today), [16](#16-a-loan-repaid-over-a-number-of-years)                                                                                                                                                                                             |
| [D8](#d8-length-is-not-a-moment)                                | Length is not a Moment.                                                   | [7](#7-current-lifestyle-until-the-nursing-home), [16](#16-a-loan-repaid-over-a-number-of-years)                                                                                                                                                                                                                                                                             |
| [D9](#d9-each-endpoint-includes-its-moments-year-or-not)        | Each Endpoint includes its Moment's Year or not: at/after, through/until. | [5](#5-lifestyle-phases-in-sequence), [6](#6-home-nurse-then-nursing-home), [7](#7-current-lifestyle-until-the-nursing-home), [11](#11-living-alone-after-the-first-death), [17](#17-survivor-benefit-as-its-own-stream), [22](#22-both-die-in-the-same-year)                                                                                                                |
| [D10](#d10-a-stream-that-stops-before-it-starts-is-empty)       | A Stream that stops before it starts is empty, not invalid.               | [9](#9-conditional-streams), [17](#17-survivor-benefit-as-its-own-stream), [22](#22-both-die-in-the-same-year)                                                                                                                                                                                                                                                               |
| [D11](#d11-no-conditional-streams)                              | No conditional Streams; Branch per order of Moments.                      | [9](#9-conditional-streams), [15](#15-worst-and-average-cases), [21](#21-comparing-two-branches)                                                                                                                                                                                                                                                                             |
| [D12](#d12-linked-amounts-are-kept-in-sync-by-hand)             | Linked amounts are kept in sync by hand.                                  | [17](#17-survivor-benefit-as-its-own-stream)                                                                                                                                                                                                                                                                                                                                 |
| [D13](#d13-a-group-is-a-labeled-set-of-streams)                 | A Group is a labeled set of Streams, built later.                         | [10](#10-a-benefit-that-offsets-a-cost), [11](#11-living-alone-after-the-first-death)                                                                                                                                                                                                                                                                                        |
| **Scenario**                                                    |                                                                           |                                                                                                                                                                                                                                                                                                                                                                              |
| [D14](#d14-the-timeline-runs-from-now-through-last-person-dies) | The timeline runs from "Now" through "Last Person dies".                  | [1](#1-pension-until-death), [4](#4-life-insurance-payout), [8](#8-the-last-n-years-of-life-not-before-today), [14](#14-the-plan-ends-at-the-last-death), [15](#15-worst-and-average-cases)                                                                                                                                                                                  |

## Decisions

### Moments

#### D1. Anchors are always Moments

- **Rule:** A Stream that starts or stops in a plain Year gets a Moment for that Year, which the user can label (e.g. "Move to Ohio").
- **Why:** One kind of Anchor instead of two. A Year that matters enough to anchor a Stream usually has a name in the user's head.
- **Revisit if:** naming a Moment for every typed Year feels like a chore, or the Moment list fills with Moments nobody shares.

#### D2. A typed Year creates a Moment for that Stream

- **Rule:** When the Stream editor gets a Year, it creates a new Moment for that Stream, unless the user picks an existing Moment.
- **Why:** Two Streams that start in the same Year by coincidence shouldn't move together. Sharing a Moment is always deliberate.
- **Revisit if:** users often re-link Streams that should have shared a Moment from the start.

#### D3. Three kinds of Moment, in three layers

- **Rule:**
  - A **Simple Moment** has a Year the user sets.
  - A **Compared Moment** is the earliest or latest of two or more Simple Moments.
  - An **Offset Moment** is N Years before or after one Simple or Compared Moment.
  - Nothing takes an Offset Moment as its input. Compared and Offset Moments are both **Calculated Moments**.
  - Moments resolve in three passes: Simple, then Compared, then Offset.
- **Why:** Fixed layers can't form a cycle (use case [12](#12-two-moments-defined-from-each-other)), yet still cover "N Years before the last of us dies" in one Scenario (use case [7b](#7b-the-nursing-home-for-whoever-dies-last)). Project scheduling tools make the same choice: one point plus a lag, not a formula language.
- **Revisit if:** a use case needs one Offset Moment to feed another, such as chained replacements (use case [19](#19-a-cost-that-recurs)). Consider recurrence before loosening the layers.

#### D4. Moments are the only shared points

- **Rule:** Streams never anchor to other Streams. Two Streams that must move together share a Moment.
- **Why:** It keeps a two-layer graph (Moments, then Streams): no cycles, and Branch, deleting and Groups stay simple. Deleting one Stream never moves another.
- **Revisit if:** Groups need to move their Streams as a unit.

#### D5. Deleting a Moment in use is refused

- **Rule:** If a Stream or Calculated Moment uses a Moment, deleting it is refused, and the editor lists what uses it.
- **Why:** The simplest safe rule. The user usually means to delete or re-anchor those Streams anyway (use case [20](#20-deleting-a-moment-many-streams-share)).
- **Revisit if:** refusing becomes tedious for widely shared Moments. Splitting the Moment is the known alternative.

#### D6. A Moment goes with the last Stream that uses it

- **Rule:** A Moment created for a Stream is deleted once no Stream or Calculated Moment uses it, and the editor says which Moments went. A Moment the user created on its own stays, and so does "Now".
- **Why:** A Moment made along with a Stream is part of that work, even when the user named or renamed it ("Sell Cleveland land", use case [3](#3-one-off-sale); "Buy camper", use case [23](#23-dropping-a-moments-original-stream-then-the-rest)). When the user drops the idea, its Moments should go too. A Moment made on its own, like "Retire", is a life event worth keeping.
- **Revisit if:** users are surprised when a Moment they named disappears.

### Streams

#### D7. A Stream has two Endpoints

- **Rule:** An **Endpoint** is a Stream's start or stop. A Stream runs between two Moments, or from one Moment for a Length. A Length can set either Endpoint, never both. Prose can still say "start" or "stop" when the side matters.
- **Why:** It matches how users describe Streams: "from retirement until Bob dies", "the last 3 Years before Bob dies". "Endpoint" is the closest word to how people talk; a Length sets an Endpoint rather than being one.
- **Revisit if:** a use case needs a Stream with no Anchor at all.

#### D8. Length is not a Moment

- **Rule:** A Length belongs to one Stream. Other Streams can't anchor to it.
- **Why:** Length is a fact about one Stream ("3 Years in a nursing home"), not a life event. It's measured from the other Endpoint after every Moment is resolved, so it never nests. It also avoids an off-by-one: a Length of 3 covers 3 Years, whereas "3 Years before" starts a Year earlier (use case [16](#16-a-loan-repaid-over-a-number-of-years)).
- **Revisit if:** "Make this start a Moment" (use case [7](#7-current-lifestyle-until-the-nursing-home)) is needed so often that Lengths should be shareable.

#### D9. Each Endpoint includes its Moment's Year or not

- **Rule:** Each Endpoint set by an Anchor says whether the Stream includes the Moment's Year. The choice is stored on the Stream, so two Streams at the same Moment can differ.

  |       | Includes the Moment's Year | Leaves it out                               |
  | ----- | -------------------------- | ------------------------------------------- |
  | Start | **at** the Moment          | **after** the Moment: starts the Year after |
  | Stop  | **through** the Moment     | **until** the Moment: stops the Year before |

- **Default:** the first Stream to link to a Moment sets its side, and defaults to at or through. That's the Stream the Moment was created for, or the first to link to a Moment that already existed (e.g. "Bob dies"). A later Stream on the opposite side defaults to after or until; on the same side, to at or through. The user can change any of these. The choice is stored when the link is made, so deleting the first Stream changes nothing.
- **Length** counts from the resolved Year: a Length of 3 starting after "Retire" (2030) covers 2031 to 2033.
- **Why:** It settles the handover Year without an Offset Moment for each handover, and matches how users talk: "until we move", "after Bob dies". It's a yes-or-no, not an offset; real offsets stay Offset Moments.
- **Revisit if:** users often override the default, or are confused about which Stream keeps a shared Year (use case [6](#6-home-nurse-then-nursing-home)).

How it plays out, from what the user says to what the model does:

| The user says                                                                                                                                                     | The model does                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "We keep our current house, then move into the duplex." ([5](#5-lifestyle-phases-in-sequence))                                                                    | Duplex living is **at** "Move into duplex" (created for it, 2031). Current living stops there, on the opposite side, so it defaults to **until**. 2031 counts once, as Duplex living.                             |
| "Home nursing from 2033, then a nursing home until Bob dies." ([6](#6-home-nurse-then-nursing-home))                                                              | Home nursing creates "Bob moves to nursing home" for its stop, **through**. The nursing home starts there, so it defaults to **after**. The move Year counts as home nursing; the user can flip both.             |
| "Bob will need 3 Years in a nursing home at the end of his life. Until then, our current lifestyle continues." ([7](#7-current-lifestyle-until-the-nursing-home)) | The nursing home is **at** "Move to nursing home" (2 Years before "Bob dies"). The lifestyle runs **until** it, so it follows the move.                                                                           |
| "After the first of us dies, household costs drop by about $25k a Year." ([11](#11-living-alone-after-the-first-death))                                           | Together runs **through** "First Person dies", the first link. Solo living starts there, so it defaults to **after**. The Year of the first death counts once, as Together.                                       |
| "When Bob dies, Alice gets his benefit instead of her own." ([17](#17-survivor-benefit-as-its-own-stream))                                                        | Bob's Social Security runs **through** "Bob dies". The Survivor Benefit defaults to **after** it. If Alice dies first, the Survivor Benefit is empty ([D10](#d10-a-stream-that-stops-before-it-starts-is-empty)). |
| "What if we both die in 2041?" ([22](#22-both-die-in-the-same-year))                                                                                              | Solo living and the Survivor Benefit start after 2041 and stop through 2041, so they're empty ([D10](#d10-a-stream-that-stops-before-it-starts-is-empty)). No Year counts twice.                                  |
| "My salary pays through the Year I retire, and the pension starts that same Year."                                                                                | The salary creates "Retire", **through**. The pension defaults to **after**; the user switches it to **at**, because both really pay that Year. A Year in both Streams is fine when meant.                        |

#### D10. A Stream that stops before it starts is empty

- **Rule:** It adds nothing to the Balance and isn't flagged. It's an **Empty Stream**, not an Invalid Stream.
- **Why:** Use cases [17](#17-survivor-benefit-as-its-own-stream) and [22](#22-both-die-in-the-same-year) stop before they start on purpose. The cost is that a Moment moved by mistake isn't flagged.
- **Revisit if:** Moments moved by mistake cause wrong plans that nobody notices. An opt-in "may be empty" per Stream is the known alternative.

#### D11. No conditional Streams

- **Rule:** When a Stream depends on which Moment comes first, the user makes one Scenario per order (Branch).
- **Why:** Many order-dependent cases need nothing extra: an Empty Stream (use case [17](#17-survivor-benefit-as-its-own-stream)) or a Compared Moment (use case [7b](#7b-the-nursing-home-for-whoever-dies-last)) covers them. Branch covers the rest (use cases [9](#9-conditional-streams), [15](#15-worst-and-average-cases)).
- **Revisit if:** users keep several Branches that differ only in the order of Moments.

#### D12. Linked amounts are kept in sync by hand

- **Rule:** Two Streams that must carry the same amount are edited separately.
- **Why:** Only use case [17](#17-survivor-benefit-as-its-own-stream) needs it; no code is justified yet.
- **Revisit if:** more Streams like use case [17](#17-survivor-benefit-as-its-own-stream) appear.

#### D13. A Group is a labeled set of Streams

- **Rule:** No subtotal and no Endpoints of its own. Groups are built later, but the term is in the glossary.
- **Why:** Use cases [10](#10-a-benefit-that-offsets-a-cost) and [11](#11-living-alone-after-the-first-death) each suggest one. None needs the Group to move its Streams, because shared Moments already do that.
- **Revisit if:** users need subtotals, or want to move a Group as a unit (see [D4](#d4-moments-are-the-only-shared-points)).

### Scenario

#### D14. The timeline runs from "Now" through "Last Person dies"

- **Rule:** Both are Moments. "Now" is the start every Stream beginning today shares. "Last Person dies" is a Compared Moment.
- **Why:** The end moves with each Branch's death Moments instead of being edited by hand (use cases [14](#14-the-plan-ends-at-the-last-death), [15](#15-worst-and-average-cases)). Moving "Now" moves every Stream that starts today (use case [1](#1-pension-until-death)).
- **Revisit if:** a plan needs to run past the last death (e.g. what heirs receive), or a Scenario has no Persons.

## Open questions and follow-ups

No model questions are open. These are known gaps, not yet decisions:

- **Recurring Streams** (use case [19](#19-a-cost-that-recurs)): a Stream that repeats on an interval. Likely a property of the Stream, not a new kind of Moment.
- **Comparing Branches** (use case [21](#21-comparing-two-branches)): matching Moments and Streams across Scenarios by what they were copied from, and fixes that don't reach copies.
- **Moments outside the timeline** (use case [9](#9-conditional-streams)): they need to be visible and editable on the Chart.

Editor and Chart follow-ups:

- **"Make this start a Moment"** turns a Length into an Offset Moment, doing the off-by-one for the user (use case [7](#7-current-lifestyle-until-the-nursing-home)).
- **Flip a relationship** between two Moments, refused if an Offset Moment depends on the one that would become an Offset (use case [13](#13-changing-which-year-is-the-known-fact)).
- **Hide a payout for whoever dies last** (use case [4](#4-life-insurance-payout)). One option: start it after the death, so it falls past the timeline's end.
- **End-cap drawing** (e.g. how an at, after, through or until Endpoint looks) and **"formula" styling** for Calculated Moments (e.g. ƒx and the rule shown next to the Year).

## Use case library

Each entry gives what the user says, how the model handles it, and the decisions it relies on.

### 1. Pension until death

"Alice's pension pays from now until Alice dies."

- At "Now", through "Alice dies".
- **Relies on:** [D7](#d7-a-stream-has-two-endpoints), [D14](#d14-the-timeline-runs-from-now-through-last-person-dies).

### 2. Survivor benefit

"The survivor keeps the larger benefit. Bob's is larger, so if Bob dies first, Alice's own Social Security stops and she receives his instead."

- Alice's Social Security runs through "First Person dies" = earliest of ("Alice dies", "Bob dies").
- Bob's Social Security runs through "Last Person dies" = latest of ("Alice dies", "Bob dies").
- This is why Compared Moments exist.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 3. One-off sale

"We sell the Cleveland land in 2032 for $150k."

- Income at "Sell Cleveland land" (a Simple Moment, 2032), Length 1. The typed Year becomes a Moment with a meaningful label.
- **Relies on:** [D1](#d1-anchors-are-always-moments), [D2](#d2-a-typed-year-creates-a-moment-for-that-stream), [D6](#d6-a-moment-goes-with-the-last-stream-that-uses-it).

### 4. Life insurance payout

"Alice's life insurance policy pays out when she dies."

- Income at "Alice dies", Length 1.
- If Alice dies last, a large payout at the end of the Chart isn't helpful. Starting it after "Alice dies" (when it usually arrives anyway) puts it past the timeline's end in that case, so it's clipped.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers), [D14](#d14-the-timeline-runs-from-now-through-last-person-dies).

### 5. Lifestyle phases in sequence

"We keep our current house, then move into the duplex."

- Duplex living is at "Move into duplex"; Current living runs until it. Walked through in [D9](#d9-each-endpoint-includes-its-moments-year-or-not).
- **Relies on:** [D4](#d4-moments-are-the-only-shared-points), [D9](#d9-each-endpoint-includes-its-moments-year-or-not).

### 6. Home nurse, then nursing home

"Home nursing from 2033, then a nursing home until Bob dies."

- Home nursing at "Bob needs home nursing" (2033), through "Bob moves to nursing home". Nursing home after the move, through "Bob dies".
- Which Stream keeps the move Year depends on which linked first. Walked through in [D9](#d9-each-endpoint-includes-its-moments-year-or-not).
- **Relies on:** [D9](#d9-each-endpoint-includes-its-moments-year-or-not).

### 7. Current lifestyle until the nursing home

"Bob will need 3 Years in a nursing home at the end of his life. Until then, our current lifestyle continues."

With "Bob dies" in 2050, the nursing home covers 2048 to 2050 and the lifestyle covers every Year up to 2047.

1. The user first describes the nursing home as a Length of 3 through "Bob dies".
2. The lifestyle should stop until the nursing home starts, but that start is the far end of a Length, and Streams can't anchor to other Streams.
3. So the start becomes a Moment: "Move to nursing home" = 2 Years before "Bob dies". The nursing home runs at it, through "Bob dies"; the lifestyle runs until it.
4. The user said 3, but the Moment says 2, because a Length of 3 counts 2050 itself. Typed by hand, "3 Years before" would give 4 Years. "Make this start a Moment" should do this step for the user.

- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers), [D4](#d4-moments-are-the-only-shared-points), [D7](#d7-a-stream-has-two-endpoints), [D8](#d8-length-is-not-a-moment), [D9](#d9-each-endpoint-includes-its-moments-year-or-not).

### 7b. The nursing home for whoever dies last

"Whichever of us dies last will spend their last 3 Years in a nursing home."

- "Move to nursing home" = 2 Years before "Last Person dies", an Offset Moment of a Compared Moment. The nursing home runs at it, through "Last Person dies"; the lifestyle runs until it.
- The order of deaths can change freely. One Branch per order was the alternative, but a Branch silently stops matching its name if the order flips.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 8. The last N Years of life, not before today

"Bob's nursing home covers his last 11 Years, but can't start before this Year."

- Length 11, through "Bob dies". The Chart clips the Stream to the timeline, matching the Sheet's `max(BobPasses − Years + 1, CurrentYear)`.
- **Relies on:** [D7](#d7-a-stream-has-two-endpoints), [D14](#d14-the-timeline-runs-from-now-through-last-person-dies).

### 9. Conditional Streams

"If Alice's Grandma dies before Alice, we get a large inheritance. If Alice dies first, we get nothing."

- One Scenario per order (Branch). Within one Scenario, the inheritance is an Income at "Grandma dies", Length 1; to leave it out, the user moves "Grandma dies" past the timeline's end, where it's clipped.
- Follow-up: a Moment outside the timeline still needs to be visible and editable.
- **Relies on:** [D10](#d10-a-stream-that-stops-before-it-starts-is-empty), [D11](#d11-no-conditional-streams).

### 10. A benefit that offsets a cost

"Long-term care insurance pays part of the nursing home cost."

- An Income anchored to the same Moments as the nursing home Expense, so both move together. The Sheet stored it as a negative expense; the glossary says it's an Income.
- A natural Group: "Nursing home, net of insurance".
- **Relies on:** [D4](#d4-moments-are-the-only-shared-points), [D13](#d13-a-group-is-a-labeled-set-of-streams).

### 11. Living alone after the first death

"After the first of us dies, household costs drop by about $25k a Year."

- Together runs through "First Person dies". Solo living starts after it and runs through "Last Person dies". Walked through in [D9](#d9-each-endpoint-includes-its-moments-year-or-not).
- A natural Group: "Living expenses", made of Together, then Solo.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers), [D9](#d9-each-endpoint-includes-its-moments-year-or-not), [D13](#d13-a-group-is-a-labeled-set-of-streams).

### 12. Two Moments defined from each other

"Mortgage paid off is 3 Years before Retire." Later: "Retire is the latest of Bob turns 65 and Mortgage paid off."

- Refused: "Mortgage paid off" is an Offset Moment, and a Compared Moment takes only Simple Moments. Allowing it would form a cycle.
- Users don't think of a relationship between two Moments as having a direction; a cycle is usually an attempt to flip it (use case [13](#13-changing-which-year-is-the-known-fact)).
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 13. Changing which Year is the known fact

"Pension starts 1 Year after Retire." Later, the pension letter says 2037, and the user wants Retire to be "1 Year before Pension starts".

- The editor could offer to flip it: "Pension starts" becomes a Simple Moment (2037) and "Retire" an Offset Moment of it.
- The flip must be refused, or carried through, if an Offset Moment such as "Mortgage paid off" uses "Retire": nothing may take an Offset Moment as its input.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 14. The plan ends at the last death

"The Balance stops mattering after the last of us dies."

- The timeline runs through "Last Person dies".
- **Relies on:** [D14](#d14-the-timeline-runs-from-now-through-last-person-dies).

### 15. Worst and average cases

"Worst case, Alice's pension stops this Year and Bob lives to 99. Average case, Alice lives to 90 and Bob to 87."

- One Scenario per case (Branch), differing mainly in the Years of the death Moments. Moments carry most of the difference, which supports anchoring Streams to Moments.
- **Relies on:** [D11](#d11-no-conditional-streams), [D14](#d14-the-timeline-runs-from-now-through-last-person-dies).

### 16. A loan repaid over a number of Years

"The buyer of our rental house pays us monthly for 7 Years from 2025."

- Income at "Sell rental house" (2025), Length 7: 2025 to 2031. The amount is each Year's total, since a Year is the smallest unit.
- The Sheet computed the stop as `start + 7`, which covers 8 Years, while other rows used `start + Years − 1`. That off-by-one is why Length counts its first Year.
- **Relies on:** [D1](#d1-anchors-are-always-moments), [D7](#d7-a-stream-has-two-endpoints), [D8](#d8-length-is-not-a-moment).

### 17. Survivor benefit as its own Stream

Use case [2](#2-survivor-benefit), with three Income Streams so the survivor benefit is visible on the Chart:

- Alice's Social Security runs through "First Person dies".
- Bob's Social Security runs through "Bob dies".
- Alice's Survivor Benefit starts after "Bob dies" and runs through "Alice dies". If Alice dies first, it's empty. Its amount matches Bob's Social Security and is kept in sync by hand.
- **Relies on:** [D9](#d9-each-endpoint-includes-its-moments-year-or-not), [D10](#d10-a-stream-that-stops-before-it-starts-is-empty), [D12](#d12-linked-amounts-are-kept-in-sync-by-hand).

### 18. A Moment at a Person's age

"Bob's pension starts the Year he turns 67."

- "Bob turns 67" is a Simple Moment whose Year the user works out; the Chart shows each Person's age in every Year to help. It doesn't follow a corrected birth year, which is acceptable because a birth year doesn't change once it's right.
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 19. A cost that recurs

"We replace the car every 8 Years, about $30k each time, from 2028 until Alice turns 85."

- No single Stream fits, because a Stream covers one unbroken run of Years. Today it's one Length 1 Expense per replacement, each with its own Moment, or a smoothed $3,750 a Year that hides the spikes.
- Chaining each replacement "8 Years after" the last would make an Offset Moment the input of another. Recurrence looks like a property of the Stream instead. Open (see [follow-ups](#open-questions-and-follow-ups)).
- **Relies on:** [D3](#d3-three-kinds-of-moment-in-three-layers).

### 20. Deleting a Moment many Streams share

"We're not moving to Ohio after all."

- "Move to Ohio" (2030) is where Alice's job stops and the Ohio housing and Ohio state tax Expenses start. It's also the input to "Sell the old house" = 1 Year after "Move to Ohio".
- Deleting it is refused, and the editor lists the three Streams and "Sell the old house". Branching first ("Stay put") keeps the original plan to compare against.
- **Relies on:** [D5](#d5-deleting-a-moment-in-use-is-refused).

### 21. Comparing two Branches

"Show me what changes if we retire 5 Years earlier." The user Branches "Base" into "Retire Early" and moves "Retire". Later they fix Alice's pension amount in Base.

- Branch copies everything, so the fix doesn't reach Retire Early.
- Comparing needs each Moment and Stream matched to its copy. Names change and Years differ by design, so matching has to use what each was copied from. Open (see [follow-ups](#open-questions-and-follow-ups)).
- **Relies on:** [D2](#d2-a-typed-year-creates-a-moment-for-that-stream), [D11](#d11-no-conditional-streams).

### 22. Both die in the same Year

"What if we both die in 2041?"

- "First Person dies" and "Last Person dies" are both 2041. Solo living (use case [11](#11-living-alone-after-the-first-death)) and the Survivor Benefit (use case [17](#17-survivor-benefit-as-its-own-stream)) start after 2041 and stop through 2041, so they're empty. Had they started at 2041, it would count twice. Walked through in [D9](#d9-each-endpoint-includes-its-moments-year-or-not).
- **Relies on:** [D9](#d9-each-endpoint-includes-its-moments-year-or-not), [D10](#d10-a-stream-that-stops-before-it-starts-is-empty).

### 23. Dropping a Moment's original Stream, then the rest

"We'll buy a camper in 2029 with a loan." Later: "Actually, we'll pay cash." Later still: "Forget the camper."

1. "Camper loan" ($6k a Year, Length 7) gets a typed start of 2029, so the editor creates "Camper loan starts" for it.
2. "Camper insurance" ($1.2k a Year) starts at the same Moment and runs until "Sell camper" = 10 Years after it, created for the insurance.
3. The user renames the shared Moment "Buy camper".
4. Paying cash: they delete the loan and add a $40k "Camper purchase" at "Buy camper". "Buy camper" stays, because others use it.
5. Dropping the idea: they delete the purchase and the insurance. "Sell camper" goes with the insurance, which leaves "Buy camper" unused, so it goes too. The editor says which Moments went.

- **Relies on:** [D2](#d2-a-typed-year-creates-a-moment-for-that-stream), [D6](#d6-a-moment-goes-with-the-last-stream-that-uses-it).

## Rejected alternatives

| Alternative                                                                                                                                        | Why not                                                                                                                                                                                                           | Instead                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A general formula grammar for Moments (e.g. `X + Y`, `max(...)` of anything)                                                                       | Too much expressiveness for the use cases, and a deep dependency graph. Scheduling tools avoid it too.                                                                                                            | [D3](#d3-three-kinds-of-moment-in-three-layers)           |
| General nesting: any Calculated Moment as the input of any other                                                                                   | Makes cycles possible (use case [12](#12-two-moments-defined-from-each-other)); no use case needs more than three layers.                                                                                         | [D3](#d3-three-kinds-of-moment-in-three-layers)           |
| Calculated Anchor: an Anchor computed from a Moment ± N Years                                                                                      | Offsets belong with Moments, so Anchors stay simple.                                                                                                                                                              | [D3](#d3-three-kinds-of-moment-in-three-layers)           |
| One Branch per order of deaths, for use case [7b](#7b-the-nursing-home-for-whoever-dies-last)                                                      | A Branch silently stops matching its name when the order flips.                                                                                                                                                   | [D3](#d3-three-kinds-of-moment-in-three-layers)           |
| Anchoring a Stream to another Stream's Endpoint (use cases [5](#5-lifestyle-phases-in-sequence), [7](#7-current-lifestyle-until-the-nursing-home)) | Brings back cycles, complicates Groups, and lets deleting one Stream silently move others.                                                                                                                        | [D4](#d4-moments-are-the-only-shared-points)              |
| Splitting a deleted Moment into one per Stream (use case [20](#20-deleting-a-moment-many-streams-share))                                           | Keeps Streams the user usually means to drop, and undoes deliberate sharing (use case [10](#10-a-benefit-that-offsets-a-cost)). Could return if refusing becomes tedious.                                         | [D5](#d5-deleting-a-moment-in-use-is-refused)             |
| Keeping a Moment once its original Stream is gone, or once it's renamed (use case [23](#23-dropping-a-moments-original-stream-then-the-rest))      | The Scenario collects unused Moments, and a rename doesn't reliably mean the user wants to keep the event.                                                                                                        | [D6](#d6-a-moment-goes-with-the-last-stream-that-uses-it) |
| "End", or only "start or stop", as the term for an Endpoint                                                                                        | "End" suggests only the stop; "start or stop" is clumsy as a single term.                                                                                                                                         | [D7](#d7-a-stream-has-two-endpoints)                      |
| A side on the Moment: each Moment marks a beginning or an ending, and every linked Stream follows                                                  | A Moment like "Retire" has no side everyone agrees on, Calculated Moments would need one too, and it hides a Stream's meaning. It survives as [D9](#d9-each-endpoint-includes-its-moments-year-or-not)'s default. | [D9](#d9-each-endpoint-includes-its-moments-year-or-not)  |
| Flagging a Stream that stops before it starts (Invalid Stream, or opt-in "may be empty")                                                           | Use cases [17](#17-survivor-benefit-as-its-own-stream) and [22](#22-both-die-in-the-same-year) do it on purpose.                                                                                                  | [D10](#d10-a-stream-that-stops-before-it-starts-is-empty) |

## Change log

- **2026-12-12:** First version: Anchors are Moments, Calculated Moments, Length, and the use case library.
- **2026-12-12:** Added [D9](#d9-each-endpoint-includes-its-moments-year-or-not) (at, after, through, until) and [D10](#d10-a-stream-that-stops-before-it-starts-is-empty) (Empty Stream, replacing Invalid Stream). [D3](#d3-three-kinds-of-moment-in-three-layers) now lets an Offset Moment take a Compared Moment; it was "a Calculated Moment's inputs are simple Moments". Decided [D5](#d5-deleting-a-moment-in-use-is-refused), [D6](#d6-a-moment-goes-with-the-last-stream-that-uses-it), [D11](#d11-no-conditional-streams) to [D14](#d14-the-timeline-runs-from-now-through-last-person-dies). Adopted "Endpoint" ([D7](#d7-a-stream-has-two-endpoints)), which had been rejected because a Length isn't an endpoint. Added use cases [7b](#7b-the-nursing-home-for-whoever-dies-last) and [18](#18-a-moment-at-a-persons-age) to 23.
- **2026-12-12:** Restructured for scanning: decision IDs, "Revisit if" for each decision, and "Relies on" for each use case.
