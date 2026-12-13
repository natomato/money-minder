# Money Minder

A long-range personal financial planner. A user lays out the money coming in and going out of their life, year by year, ties it to the life events that change it, and saves what-if versions to compare and share. It grew out of a Google Sheet.

## Planning

**Scenario**:
A named, self-contained what-if (e.g. "Lose Pension", "Retire Early") holding its own Household, Moments, Streams and timeline. Nothing is shared between Scenarios, so editing one never changes another. Private to its owner unless shared, in which case others can view it but not edit it.
_Avoid_: Plan, version, snapshot

**Household**:
The facts a Scenario is about: its People and its Starting Balance. Each Scenario has its own Household.
_Avoid_: Plan, profile, source data

**Person**:
A member of the Household, known by name and birth year, so the Chart can show their age in every Year. Each Person has a Death Moment. A Scenario has at least one Person.
_Avoid_: Member, user

**Chart**:
The interactive view of one Scenario, where Moments and Streams are arranged on a timeline and the projected Balance updates as they're edited.
_Avoid_: Graph

**Branch**:
To create a new Scenario as a copy of an existing one, so it can be changed without affecting the original.
_Avoid_: Fork, duplicate, save as

**Starting Balance**:
The money on hand at the beginning of a Scenario's timeline.
_Avoid_: Savings

**Balance**:
The cash on hand in a given Year: the Starting Balance plus the net of every Stream's Yearly Amounts up to and including that Year. This is what the Chart's bars show.
_Avoid_: Net worth (that would also count assets and debts, which aren't modelled)

## Timeline

**Year**:
The smallest unit of time. Anything that happens within a calendar year occupies that one Year on the timeline.
_Avoid_: Date

**Timeline**:
The Years a Scenario covers: at the Moment "Now" through the Compared Moment "Last Person dies", the latest of the Persons' Death Moments. "Now" can be moved but never deleted. A Stream that runs past either end counts only the Years inside it.
_Avoid_: First Year, last Year, horizon

**Death Moment**:
The Simple Moment a Person dies in (e.g. "Alice dies"). It is a source of "Last Person dies", and goes only when its Person is removed.
_Avoid_: End of life

**Moment**:
A named life event fixed to a Year (e.g. "Bob dies", "Retire"), which Streams can be anchored to so that moving the Moment moves every Stream tied to it.
_Avoid_: Event, milestone

**Simple Moment**:
A Moment whose Year the user sets directly (e.g. "Alice dies" in 2048, "Move into duplex" in 2031).
_Avoid_: Fixed moment, plain moment

**Created for a Stream**:
Said of a Simple Moment the Stream editor made for a Stream from a Typed Year (e.g. "Camper loan starts"). It is deleted once no Stream or Calculated Moment uses it; a Moment the user created on its own stays.
_Avoid_: Auto moment, implicit moment, temporary moment

**Typed Year**:
A Year typed into the Stream editor for an Endpoint. It isn't an Endpoint itself: saving the Stream turns it into a Simple Moment Created for a Stream, and the Endpoint becomes an Anchor to that Moment.
_Avoid_: Year Anchor, fixed Year, literal Year

**Calculated Moment**:
A Moment whose Year comes from other Moments, so it moves whenever they do: a Compared Moment or an Offset Moment. Moments resolve in three fixed layers (Simple, then Compared, then Offset), so they can never form a cycle.
_Avoid_: Derived moment, combined moment

**Compared Moment**:
A Calculated Moment whose Year is the earliest or the latest of one or more Simple Moments (e.g. "First Person dies" is the earliest of "Alice dies" and "Bob dies").
_Avoid_: Min/max moment

**Offset Moment**:
A Calculated Moment N Years before or after one Simple or Compared Moment (e.g. "Move to nursing home" is 2 Years before "Last Person dies"). Nothing can use an Offset Moment as its input.
_Avoid_: Relative moment, lag

**Stream**:
A user-defined flow of money, either coming in (Income) or going out (Expense), described by a name, a yearly amount, and when it starts and stops. The amount is never negative; whether it's Income or Expense sets the direction, so a benefit that offsets a cost is an Income. A one-off amount, such as a property sale or a life insurance payout, is a Stream with a Length of 1.
_Avoid_: Line item, cash flow, lump sum, adjustment, negative expense

**Yearly Amounts**:
The amount a Stream contributes in each Year of the timeline. Always calculated from the Stream, never entered or stored directly.
_Avoid_: Stream data, values

**Anchor**:
A Moment, plus whether it's Inclusive or Exclusive. An Anchor sets one Endpoint of a Stream, and at least one of a Stream's Endpoints is set by an Anchor.
_Avoid_: Boundary, stream boundary, Date

**Inclusive**:
An Anchor whose Moment's Year is one of the Years the Stream covers. An Inclusive start is "at" the Moment; an Inclusive stop runs "through" it.
_Avoid_: Closed

**Exclusive**:
An Anchor whose Moment's Year isn't one of the Years the Stream covers, so the Stream starts the Year after the Moment or stops the Year before it. An Exclusive start is "after" the Moment; an Exclusive stop runs "until" it.
_Avoid_: Open

**Endpoint**:
The start or the stop of a Stream. Each Endpoint is set either by an Anchor or by a Length counted from the other Endpoint, and at most one by a Length.
_Avoid_: End, boundary

**Length**:
How many Years a Stream lasts, counting its first Year. It can set either Endpoint in place of an Anchor, but not both. A Length of 1 is exactly one Year.
_Avoid_: Duration, set duration

**Empty Stream**:
A Stream whose stop comes before its start, often on purpose (e.g. a survivor benefit when the survivor dies first). It adds nothing to the Balance and isn't flagged.
_Avoid_: Invalid stream, broken stream, error

**Group**:
A labeled set of Streams shown together on the Chart (e.g. "Living expenses": Together, then Solo living). It doesn't change when its Streams start or stop, or what they add to the Balance.
_Avoid_: Category, bundle, folder
