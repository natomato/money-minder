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
A member of the Household, known by name and birth year, so the Chart can show their age in every Year.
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

**Moment**:
A named life event fixed to a Year (e.g. "Bob dies", "Retire"), which Streams can be anchored to so that moving the Moment moves every Stream tied to it.
_Avoid_: Event, milestone

**Calculated Moment**:
A Moment whose Year is the earliest or the latest of a chosen set of other Moments (e.g. "First Person dies" is the earliest of "Alice dies" and "Bob dies"), so it moves whenever they do.
_Avoid_: Derived moment, combined moment

**Stream**:
A user-defined flow of money, either coming in (Income) or going out (Expense), described by a name, a yearly amount, and when it starts and stops. The amount is never negative; whether it's Income or Expense sets the direction, so a benefit that offsets a cost is an Income. A one-off amount, such as a property sale or a life insurance payout, is a Stream with a Length of 1.
_Avoid_: Line item, cash flow, lump sum, adjustment, negative expense

**Yearly Amounts**:
The amount a Stream contributes in each Year of the timeline. Always calculated from the Stream, never entered or stored directly.
_Avoid_: Stream data, values

**Anchor**:
What fixes the Year a Stream starts or stops: a specific Year, or a Moment. Each Stream has a start and a stop, and at least one of them must be an Anchor.
_Avoid_: Boundary, stream boundary, Date

**Length**:
How many Years a Stream lasts, counting its first Year. It can replace either the start or the stop Anchor, but not both. A Length of 1 is exactly one Year.
_Avoid_: Duration, set duration

**Invalid Stream**:
A Stream whose stop comes before its start, usually because a Moment moved. It stays visible on the Chart, marked as invalid, and adds nothing to the Balance until it's fixed.
_Avoid_: Broken stream, error
