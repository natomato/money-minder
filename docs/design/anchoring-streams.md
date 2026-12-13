# Anchoring and composing Streams

A working record of how a Stream's Endpoints are fixed to the timeline, how Moments relate to each other, and how Streams might later be composed. It collects the decisions made so far, the questions still open, and a library of use cases showing how users think about Streams. Add a use case whenever a new one turns up; test each proposal against the whole library.

This doc describes the **target model**, not the current code. Where the two differ (for example, the code still allows a Year as an Anchor, always includes a stop's own Year, and marks Invalid Streams), the doc is ahead and the code will follow. Vocabulary follows `GLOSSARY.md`, which matches the doc. "The Sheet" is the original planning spreadsheet; names and amounts from it have been changed.

## Where we've landed

| Decision                                                                                                                                                                                                                                                                 | Why                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A Stream runs **between two Moments**, or from **one Moment for a Length**. A Length can set either Endpoint, never both.                                                                                                                                                | It matches how users describe Streams: "from retirement until Bob dies", "the last 3 Years before Bob dies".                                                                                                                                                                                                                      |
| **Anchors are always Moments.** A Stream that starts or stops in a plain Year gets a Moment for that Year, which the user can label (e.g. "Move to Ohio").                                                                                                               | One kind of Anchor instead of two. A Year that matters enough to anchor a Stream usually has a name in the user's head.                                                                                                                                                                                                           |
| When the Stream editor gets a Year, it **creates a new Moment for that Stream**, unless the user picks an existing Moment.                                                                                                                                               | Two Streams that start in the same Year by coincidence shouldn't move together. Sharing a Moment is always deliberate.                                                                                                                                                                                                            |
| **Calculated Moment** stays as the term for a Moment whose Year comes from other Moments. It has two kinds: a **Compared Moment** (earliest of or latest of) and an **Offset Moment** (N Years before or after). A Moment the user sets directly is a **Simple Moment**. | A calculated value is something you don't type into; spreadsheet users know this. "Formula" styling (e.g. ƒx, the rule shown next to the Year) is a UX decision for later.                                                                                                                                                        |
| **Moments compose in three fixed layers.** A Compared Moment's inputs are Simple Moments. An Offset Moment's input is one Simple or Compared Moment. Nothing takes an Offset Moment as its input. Moments resolve in three passes: Simple, then Compared, then Offset.   | Fixed layers can't form a cycle (use case 12), and still cover "N Years before the last of us dies" (use case 7b) in one Scenario. No use case needs general nesting.                                                                                                                                                             |
| **Length is not a Moment.**                                                                                                                                                                                                                                              | Length is a fact about one Stream ("3 Years in a nursing home"), not a life event others should anchor to. It's measured from the Stream's other side after every Moment is resolved, so it never nests. It also avoids the off-by-one an offset causes: Length 3 covers 3 Years, whereas "3 Years before" starts a Year earlier. |
| **Moments are the only shared points.** Streams never anchor to other Streams.                                                                                                                                                                                           | It keeps a two-layer graph (Moments, then Streams): no cycles, and Branch, deleting and future grouping stay simple.                                                                                                                                                                                                              |
| **Each Endpoint includes its Moment's Year or leaves it out:** a start is **at** or **after** the Moment, a stop is **through** or **until** it. See [Handovers](#handovers-at-after-through-and-until).                                                                 | It settles the handover Year (use cases 5, 6, 7, 11, 17) without a Calculated Moment for each handover, and matches how users talk: "until we move", "after Bob dies". Each Stream says what it means, so no Stream depends on another and Moments stay plain Years.                                                              |
| **A Stream that stops before it starts is empty**, not invalid.                                                                                                                                                                                                          | Use cases 17 and 22 stop before they start on purpose. The cost is that a Moment moved by mistake isn't flagged.                                                                                                                                                                                                                  |
| **Deleting a Moment that anything is anchored to is refused**, and the editor lists the Streams and Calculated Moments that use it.                                                                                                                                      | The simplest safe rule (use case 20). A fancier answer, such as splitting the Moment, can come later if it's needed.                                                                                                                                                                                                              |
| **A Moment created for a Stream goes with the last Stream that uses it.** When no Stream or Calculated Moment uses it any more, it's deleted, and the editor says which Moments went. A Moment the user created on its own stays, and so does "Now".                     | A Moment made along with a Stream is part of that work, even when the user named or renamed it ("Sell Cleveland land", use case 3; "Buy camper", use case 23). When the user drops the whole idea, its Moments should go too. A Moment made on its own, like "Retire", is a life event worth keeping.                             |
| **No conditional Streams.** When a Stream depends on which Moment comes first, the user makes one Scenario per order (Branch).                                                                                                                                           | Use cases 9 and 15. Some order-dependent cases need nothing extra: a Stream that stops before it starts is empty (use case 17), and a Compared Moment follows whoever dies first or last (use case 7b).                                                                                                                           |
| **The timeline runs from "Now" through "Last Person dies".** Both are Moments.                                                                                                                                                                                           | The end moves with the death Moments in each Branch, instead of being edited by hand (use cases 14, 15). "Now" is the start every Stream that begins today shares (use case 1).                                                                                                                                                   |
| **Amounts linked between Streams are kept in sync by hand** for now.                                                                                                                                                                                                     | Only use case 17 needs it; no code is justified yet.                                                                                                                                                                                                                                                                              |
| **A Group is a labeled set of Streams.** No subtotal and no Endpoints of its own for now. Groups are built later, but the term is in the glossary.                                                                                                                       | Use cases 10, 11 and 17 each suggest one. None needs the Group to move its Streams, because shared Moments already do that.                                                                                                                                                                                                       |
| **Endpoint** is the name for a Stream's start or stop. Each is set by an Anchor or by a Length counted from the other Endpoint. Prose can still say "start" or "stop" when the side matters.                                                                             | It's closest to how people talk. A Length doesn't have to feel like an endpoint, because it sets one rather than being one.                                                                                                                                                                                                       |
| End-cap drawing (e.g. a square block for a Stream anchored to a plain Year) is **decided later**.                                                                                                                                                                        | It's a UX decision and doesn't affect the model.                                                                                                                                                                                                                                                                                  |

**Prior art.** Project scheduling (Gantt charts, MS Project, the critical path method) solved the same problem: Task ≈ Stream, Milestone ≈ Moment, Duration ≈ Length, dependency with lag ≈ "N Years after", and summary task ≈ a group of Streams. Two lessons carry over: use fixed-shape dependencies (one point plus a lag), not a general formula language; and get composition from grouping, not from smarter Anchors.

## Handovers: at, after, through and until

Decided. Every Endpoint set by an Anchor is anchored to a Moment and says whether the Stream includes that Moment's Year:

|       | Includes the Moment's Year | Leaves it out                               |
| ----- | -------------------------- | ------------------------------------------- |
| Start | **at** the Moment          | **after** the Moment: starts the Year after |
| Stop  | **through** the Moment     | **until** the Moment: stops the Year before |

- **Stored on the Stream.** Each Endpoint has its own choice, so two Streams linked to the same Moment can differ. It's a yes-or-no, not an offset; "N Years before/after" stays an Offset Moment.
- **The editor's default.** The first Stream to link to a Moment sets its side. That's the Stream the editor created the Moment for, or, for a Moment that already existed (e.g. "Bob dies", or a Compared Moment), whichever Stream linked to it first. The first link defaults to at or through. A later Stream that links on the opposite side defaults to after or until; on the same side, to at or through. The user can change any of these. The choice is stored when the link is made, so deleting or re-anchoring the first Stream changes nothing.
- **Length** counts from the resolved Year: a Length of 3 starting after "Retire" (2030) covers 2031 to 2033.
- **Empty Streams.** A Stream whose stop resolves to a Year before its start is empty: it contributes nothing and isn't flagged. This replaces the glossary's Invalid Stream. The cost is that a Moment moved by mistake no longer shows a warning.

### How it plays out

Each example gives what the user says, then what the model does.

**"We keep our current house, then move into the duplex."** (use case 5)

- The user adds "Duplex living" starting in 2031. The editor creates "Move into duplex" (2031) for it, and the start is **at** the move.
- The user adds "Current living" and picks "Move into duplex" as its stop. That's the opposite side from Duplex living, so it defaults to **until**.
- Current living covers every Year up to 2030 and Duplex living covers 2031 on. The move Year is counted once.

**"Home nursing from 2033, then a nursing home until Bob dies."** (use case 6)

- Home nursing starts **at** "Bob needs home nursing" (2033), and its stop creates "Bob moves to nursing home", **through**.
- The nursing home starts at the move. Home nursing linked first and on the other side, so this defaults to **after**. It stops **through** "Bob dies".
- The move Year counts as home nursing. Whichever Stream links first keeps the shared Year; if the user means the nursing home to pay for the move Year, they switch home nursing to until and the nursing home to at.

**"Bob will need 3 Years in a nursing home at the end of his life. Until then, our current lifestyle continues."** (use case 7)

- "Move to nursing home" is 2 Years before "Bob dies". The nursing home runs **at** it, through "Bob dies".
- The current lifestyle runs **until** "Move to nursing home", so it follows the move wherever it goes.

**"After the first of us dies, household costs drop by about $25k a Year."** (use case 11)

- "Together" stops **through** "First Person dies", a Compared Moment. It's the first Stream to link to it.
- "Solo living" starts at "First Person dies", on the opposite side, so it defaults to **after**. It stops **through** "Last Person dies".
- The Year of the first death counts once, as Together.

**"When Bob dies, Alice gets his benefit instead of her own."** (use case 17)

- Bob's Social Security stops **through** "Bob dies", the first link.
- Alice's Survivor Benefit starts at "Bob dies", on the opposite side, so it defaults to **after**. It stops **through** "Alice dies".
- The larger benefit counts once in the Year Bob dies. If Alice dies first, the Survivor Benefit stops before it starts, so it's empty.

**"What if we both die in 2041?"** (use case 22)

- Together runs through 2041. Solo living starts after 2041 and stops through 2041, so it's empty. So is the Survivor Benefit.
- No Year counts twice, and nothing is flagged.

**"My salary pays through the Year I retire, and the pension starts that same Year."**

- The salary's stop creates "Retire", **through**.
- The pension starts at "Retire", on the opposite side, so it defaults to **after**. The user switches it to **at**, because both really pay that Year.
- The default only guesses. A Year that counts in both Streams is fine when the user means it.

## Open questions

None right now. Use cases 19 (recurring Streams) and 21 (comparing Branches) raise pressures that may become questions.

## Use case library

Each entry gives what the user says, how it maps to the target model, and what pressure it puts on the design.

### 1. Pension until death

"Alice's pension pays from now until Alice dies."

- Start: "Now", the Moment the timeline starts at. Stop: "Alice dies".
- Pressure: none; the basic case. Every Stream that begins today shares "Now", so moving the timeline's start moves them all.

### 2. Survivor benefit

"The survivor keeps the larger benefit. Bob's is larger, so if Bob dies first, Alice's own Social Security stops and she receives his instead."

Two Income Streams, one per Person:

- Alice's Social Security runs through "First Person dies" = earliest of (Alice dies, Bob dies).
- Bob's Social Security runs through "Last Person dies" = latest of (Alice dies, Bob dies).
- Pressure: this is why Compared Moments exist. Both take Simple Moments as inputs.

### 3. One-off sale

"We sell the Cleveland land in 2032 for $150k."

- Income, start "Sell Cleveland land" (a Simple Moment, 2032), Length 1.
- Pressure: a Year becomes a labeled Moment, and that label is meaningful.

### 4. Life insurance payout

"Alice's life insurance policy pays out when she dies."

- Income, start at "Alice dies", Length 1.
- Pressure: none; the basic case.
- Note: if Alice dies last, a large payout at the end of the Chart isn't helpful, so it might be nice to hide it for whoever dies last. One option now that the timeline runs through "Last Person dies": start the payout after "Alice dies", when it usually arrives anyway. If she dies last, it falls past the end and is clipped.

### 5. Lifestyle phases in sequence

"We keep our current house, then move into the duplex."

- Simple Moment: "Move into duplex".
- Expense Stream "Duplex living": starts at "Move into duplex".
- Expense Stream "Current living": stops until "Move into duplex".
- Pressure: the handover Year. Settled; see [Handovers](#handovers-at-after-through-and-until).

### 6. Home nurse, then nursing home

"Home nursing from 2033, then a nursing home until Bob dies."

- Simple Moments: "Bob needs home nursing" (2033) and "Bob moves to nursing home". Home nursing: at "Bob needs home nursing", through the move. Nursing home: after the move, through "Bob dies".
- Pressure: the same handover as use case 5, settled the same way. Which Stream keeps the move Year depends on which linked first.

### 7. Current lifestyle until the nursing home

"Bob will need 3 Years in a nursing home at the end of his life. Until then, our current lifestyle continues."

With "Bob dies" in 2050, the nursing home covers 2048 to 2050 and the current lifestyle covers every Year up to 2047.

1. The user first describes the nursing home as a Length of 3 through "Bob dies". That covers 2048 to 2050 on its own.
2. The current lifestyle should stop until the nursing home starts, but that start is the far end of a Length, not a Moment, and Streams can't anchor to other Streams.
3. So the start becomes a Moment: "Move to nursing home" = 2 Years before "Bob dies" (2048). The nursing home runs at "Move to nursing home", through "Bob dies". The current lifestyle runs until "Move to nursing home".
4. The user said 3, but the Moment says 2, because a Length of 3 counts 2050 itself. Typed by hand, "3 Years before" would give 4 Years of nursing home. The editor should do this step for the user: "Make this start a Moment" on the nursing home turns Length 3 into "2 Years before Bob dies".

- Pressure: the editor needs "Make this start a Moment". The model needs nothing new: "2 Years before Bob dies" is an Offset Moment of a Simple Moment.

### 7b. The nursing home for whoever dies last

"Whichever of us dies last will spend their last 3 Years in a nursing home."

- "Last Person dies" is a Compared Moment: latest of ("Alice dies", "Bob dies").
- "Move to nursing home" is an Offset Moment: 2 Years before "Last Person dies".
- The nursing home runs at "Move to nursing home", through "Last Person dies". The current lifestyle runs until "Move to nursing home".
- Pressure: this is why an Offset Moment can take a Compared Moment as its input. The order of deaths can change freely, and the nursing home follows whoever dies last. Branch (one Scenario per order) was the alternative, but a Branch stops matching its name, without warning, if the user flips the order of deaths.

### 8. The last N Years of life, not before today

"Bob's nursing home covers his last 11 Years, but can't start before this Year."

- Start: Length 11. Stop: "Bob dies". The Chart clips the Stream to the timeline, which matches the Sheet's `max(BobPasses − Years + 1, CurrentYear)`.
- Pressure: Length counted back from the stop. Clipping already handles "not before today", as long as the timeline starts this Year.

### 9. Conditional Streams

"If Alice's Grandma dies before Alice, we get a large inheritance. If Alice dies first, we get nothing."

- Whether the Stream pays depends on the order of Moments. There are no conditional Streams, so the answer is one Scenario per order (Branch).
- Within one Scenario, the inheritance is an Income at "Grandma dies", Length 1. To leave it out, the user moves "Grandma dies" past the end of the timeline, where clipping drops it.
- Pressure: a Moment outside the timeline still needs to be visible and editable on the Chart.

### 10. A benefit that offsets a cost

"Long-term care insurance pays part of the nursing home cost."

- An Income anchored to the same Moments as the nursing home Expense. The Sheet stored it as a negative expense; the glossary says it's an Income.
- Pressure: shows why shared Moments matter, since both Streams must move together. It's also a candidate for a Group: "Nursing home, net of insurance".

### 11. Living alone after the first death

"After the first of us dies, household costs drop by about $25k a Year."

- The "Together" Expense runs through "First Person dies". A cheaper "Solo living" Expense starts after "First Person dies" and runs through "Last Person dies".
- Pressure: a handover at a Compared Moment, settled by "after" without an offset (see [Handovers](#handovers-at-after-through-and-until)). Also a natural Group: "Living expenses" made of Together, then Solo.

### 12. Two Moments defined from each other

"Mortgage paid off is 3 Years before Retire." Later: "Retire is the latest of Bob turns 65 and Mortgage paid off."

- Refused: "Mortgage paid off" is an Offset Moment, and a Compared Moment's inputs must be Simple Moments. Allowing it would form a cycle.
- Pressure: this is why Moments compose in fixed layers. Users don't think of a relationship between two Moments as having a direction, and a cycle is usually an attempt to flip it. Use case 13 is the most common form. "Bob turns 65" is a Simple Moment (use case 18).

### 13. Changing which Year is the known fact

"Pension starts 1 Year after Retire." Later, the pension letter says 2037, and the user wants Retire to be "1 Year before Pension starts".

- The editor could offer to flip the relationship instead of refusing it: make "Pension starts" a Simple Moment (2037) and "Retire" "1 Year before Pension starts".
- Pressure: an editor operation, not a model change; both states obey the layers. But if an Offset Moment uses "Retire" as its input (e.g. "Mortgage paid off" in use case 12), flipping makes Retire an Offset Moment, and nothing may take an Offset Moment as its input. So the flip must be refused or carried through to those Moments too.

### 14. The plan ends at the last death

"The Balance stops mattering after the last of us dies."

- The timeline runs through "Last Person dies" = latest of ("Alice dies", "Bob dies"). The code still stores a plain last Year.
- Pressure: settled; the end is a Moment, so it moves with the death Moments.

### 15. Worst and average cases

"Worst case, Alice's pension stops this Year and Bob lives to 99. Average case, Alice lives to 90 and Bob to 87."

- One Scenario per case (Branch), which differ mainly in the Years of the death Moments.
- Pressure: Moments carry most of the difference between Scenarios, which supports keeping Streams anchored to Moments.

### 16. A loan repaid over a number of Years

"The buyer of our rental house pays us monthly for 7 Years from 2025."

- Income, start "Sell rental house" (a Simple Moment, 2025), Length 7, so it covers 2025 to 2031. The amount is the total of each Year's monthly payments, since a Year is the smallest unit.
- Pressure: the Sheet itself computed the stop as `start + 7`, which covers 8 Years, while other rows used `start + Years − 1`. The off-by-one confused even the Sheet's author, which is why Length is defined as counting the first Year.

### 17. Survivor benefit as its own Stream

The same situation as use case 2, modeled with three Income Streams so the survivor benefit is visible on the Chart:

- Alice's Social Security runs through "First Person dies".
- Bob's Social Security runs through "Bob dies".
- Alice's Survivor Benefit starts after "Bob dies" and runs through "Alice dies".
- Pressure: all three settled.
  - The Survivor Benefit has the same amount as Bob's Social Security, and the user keeps the two in sync by hand. Settled for now.
  - If Alice dies first, the Survivor Benefit stops before it starts, so it's empty. Settled.
  - Starting the Survivor Benefit "after" keeps the larger benefit from counting twice in the Year Bob dies. Settled; Bob's Social Security links to "Bob dies" first, so "after" is the default.

### 18. A Moment at a Person's age

"Bob's pension starts the Year he turns 67."

- "Bob turns 67" is a Simple Moment whose Year the user works out from Bob's birth year. No Calculated Moment takes a Person as its input, so the Moment doesn't follow a corrected birth year.
- The trade-off is acceptable: a Person's birth year doesn't change once it's entered correctly.
- Pressure: little. The Chart already shows each Person's age in every Year, which helps the user find the Year.

### 19. A cost that recurs

"We replace the car every 8 Years, about $30k each time, from 2028 until Alice turns 85."

- No single Stream fits, because a Stream covers one unbroken run of Years. Today it's one Length 1 Expense per replacement, each with its own Moment (2028, 2036, 2044, …), or a smoothed $3,750 a Year Expense that hides the spikes.
- Pressure: changing the interval means re-anchoring every copy, and chaining each replacement "8 Years after" the previous one would make an Offset Moment the input of another, which the layers don't allow. Recurrence looks like a property of the Stream (an interval within its start and stop), not a new kind of Moment or Anchor. The stop, "Alice turns 85", is a Simple Moment (use case 18). No open question covers this yet.

### 20. Deleting a Moment many Streams share

"We're not moving to Ohio after all."

- "Move to Ohio" (a Simple Moment, 2030) is where Alice's current job stops and where the Ohio housing and Ohio state tax Expenses start. It's also the input to "Sell the old house" = 1 Year after "Move to Ohio", where a Length 1 Income starts.
- Settled: deleting "Move to Ohio" is refused, and the editor lists the three Streams and "Sell the old house". The user deletes or re-anchors each, then deletes the Moment. Branching first ("Stay put") keeps the original plan to compare against.

### 21. Comparing two Branches

"Show me what changes if we retire 5 Years earlier." The user Branches "Base" into "Retire Early" and moves "Retire" 5 Years earlier. Later they find Alice's pension amount was wrong and fix it in Base.

- Branch copies everything, so the fix doesn't reach Retire Early; the user has to repeat it.
- Comparing the two needs the Moments and Streams of one Scenario matched to the other's. Names can be edited and Years differ by design, so matching has to use what each was copied from.
- Pressure: supports anchoring to Moments, since the real difference is one Moment (as in use case 15). But because the editor makes a Moment for each Stream, a Scenario holds many Moments, and a comparison that can't match them would report noise. No open question covers comparing Branches yet.

### 22. Both die in the same Year

"What if we both die in 2041?"

- "First Person dies" and "Last Person dies" are both 2041.
- In use case 11, Together runs through 2041, and Solo starts after 2041 but runs through 2041. In use case 17, the Survivor Benefit starts after Bob dies (2041) and runs through Alice dies (2041).
- Pressure: a tie leaves Solo and the Survivor Benefit stopping before they start, so they're empty, as the user expects. Settled; see [Handovers](#handovers-at-after-through-and-until). Had they started "at" instead of "after", 2041 would count twice.

### 23. Dropping a Moment's original Stream, then the rest

"We'll buy a camper in 2029 with a loan." Later: "Actually, we'll pay cash." Later still: "Forget the camper."

1. The user adds "Camper loan", an Expense of $6k a Year with Length 7, and types 2029 as its start. The editor creates "Camper loan starts" (2029) for it. The loan covers 2029 to 2035.
2. The user adds "Camper insurance", $1.2k a Year, and picks "Camper loan starts" as its start, because the insurance begins when they buy. For its stop they make "Sell camper" = 10 Years after "Camper loan starts" (an Offset Moment, 2039), created for the insurance. Insurance runs at "Camper loan starts", until "Sell camper": 2029 to 2038.
3. The Moment no longer means only the loan, so the user renames it "Buy camper".
4. They decide to pay cash. They delete "Camper loan" and add "Camper purchase", $40k at "Buy camper", Length 1. "Buy camper" stays, because the insurance and "Sell camper" use it.
5. They drop the camper idea and delete "Camper purchase" and "Camper insurance". "Sell camper" was created for the insurance and nothing else uses it, so it goes. Now nothing uses "Buy camper". Does it go too?

| Rule                                                                      | "Buy camper" after step 5 | Feels right when…                                                     |
| ------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------- |
| Created for a Stream forever: it goes when its original Stream goes       | Already gone in step 4    | Never here: the insurance still needed it. Ruled out by the decision. |
| Once the original Stream is gone, the Moment counts as created on its own | Stays, unused             | The user still thinks of "buying a camper" as a life event.           |
| It goes with the last Stream that uses it                                 | Deleted                   | The user dropped the whole idea, which is the usual case.             |
| Renaming it adopts it: a renamed Moment counts as created on its own      | Stays, unused             | The rename in step 3 showed the user cares about the event itself.    |

- Decided: it goes with the last Stream that uses it, so "Buy camper" is deleted along with the insurance.
- Pressure: step 5 is a cascade. Deleting the insurance deletes "Sell camper", which leaves "Buy camper" unused. One delete removes two Moments, so the editor says which Moments went.

## Rejected alternatives

- **A general formula grammar** for Anchors and Moments (e.g. `X + Y`, `max(...)` of anything): too much expressiveness for the use cases, and it makes the dependency graph deep. Project scheduling tools avoid it for the same reason.
- **Anchoring a Stream to another Stream's Endpoint** (use cases 5 and 7): it brings back cycles, makes grouping harder, and lets deleting one Stream silently move others. Use a shared Moment instead.
- **A side on the Moment** (handover, use case 5): each Moment would mark when something begins or when something has ended, taken from the Stream it was created for, and every Stream linked to it would follow. Rejected for a side on each Stream's link: a Moment like "Retire" has no side everyone agrees on, Calculated Moments would need one too, and it hides a Stream's meaning on the Moment. Tying the side to the Stream the Moment was created for instead would let deleting that Stream shift others by a Year. The idea survives as the editor's default.
- **Flagging a Stream that stops before it starts** (the glossary's Invalid Stream, or an opt-in "may be empty" per Stream): rejected for always treating it as empty, because use cases 17 and 22 do it on purpose.
- **Splitting a deleted Moment into one per Stream** (use case 20): it keeps Streams the user usually means to drop, and undoes sharing that was deliberate (use case 10). Refusing and listing is simpler; this can be revisited.
- **General nesting** (any Calculated Moment as the input of any other): it makes cycles possible (use case 12), and no use case needs more than the three fixed layers.
- **Keeping a Moment once its original Stream is gone**, or once the user renames it (use case 23): the Scenario would collect unused Moments, and a rename doesn't reliably mean the user wants to keep the event.
- **Calculated Anchor** (an Anchor computed from a Moment ± N Years): replaced by the Offset Moment, so offsets live with Moments and Anchors stay simple.
