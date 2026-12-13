// Scenario projection: turns a Scenario's definitions (timeline, Household,
// Moments, Streams) into what happens in each Year. Pure: no database, no UI.
// Vocabulary follows GLOSSARY.md.

/**
 * What fixes the Year a Stream starts or stops: a Moment, plus whether the
 * Stream covers the Moment's Year. An Inclusive start is at the Moment and an
 * Inclusive stop runs through it; an Exclusive start is after the Moment and
 * an Exclusive stop runs until it.
 */
export interface Anchor {
  kind: "moment";
  momentId: string;
  inclusive: boolean;
}

/** How many Years a Stream lasts, counting its first Year; replaces the start or the stop Anchor. */
export interface Length {
  kind: "length";
  years: number;
}

/** One of a Stream's two Endpoints: its start or its stop. */
export type Side = "start" | "stop";

export interface StreamInput {
  id: string;
  direction: "income" | "expense";
  amountPerYear: number;
  start: Anchor | Length;
  stop: Anchor | Length;
}

export interface YearSpan {
  firstYear: number;
  lastYear: number;
}

/** A Simple Moment: a Moment with a Year of its own. */
export interface SimpleMoment {
  id: string;
  year: number;
}

/** Which of its inputs' Years a Compared Moment takes. */
export type ComparedMomentRule = "earliest" | "latest";

/**
 * A Compared Moment: its Year is the earliest or the latest Year of its
 * sources, which are Simple Moments.
 */
export interface ComparedMoment {
  id: string;
  rule: ComparedMomentRule;
  sourceIds: string[];
}

/**
 * An Offset Moment: a signed number of Years (negative for before) from one
 * Simple or Compared Moment.
 */
export interface OffsetMoment {
  id: string;
  offsetOf: string;
  years: number;
}

export type MomentInput = SimpleMoment | ComparedMoment | OffsetMoment;

export interface PersonInput {
  id: string;
  birthYear: number;
}

export interface ScenarioInput<S extends StreamInput = StreamInput> {
  /** The Moment the timeline starts at: "Now". */
  nowMomentId: string;
  /** The Moment the timeline runs through: "Last Person dies". */
  lastPersonDiesMomentId: string;
  startingBalance: number;
  people: PersonInput[];
  moments: MomentInput[];
  streams: S[];
}

export interface StreamProjection<S extends StreamInput = StreamInput> {
  stream: S;
  /**
   * The resolved first and last Year; null when they can't be resolved. A
   * last Year before the first makes an Empty Stream.
   */
  firstYear: number | null;
  lastYear: number | null;
  /**
   * The part of the Stream that falls within the timeline; null for an
   * Empty Stream or one entirely outside the timeline.
   */
  spanInTimeline: YearSpan | null;
  /** One amount per Year of the timeline, aligned with `years`. */
  yearlyAmounts: number[];
}

export interface YearProjection {
  year: number;
  income: number;
  expense: number;
  /** Income minus Expense for this Year. */
  netChange: number;
  /** Starting Balance plus every net change up to and including this Year. */
  balance: number;
}

export interface MomentProjection {
  id: string;
  /** The Moment's Year; null for a Calculated Moment that can't be resolved. */
  year: number | null;
}

export interface ScenarioProjection<S extends StreamInput = StreamInput> {
  /**
   * The timeline: every Year at "Now" through "Last Person dies". None when
   * either has no Year, or "Last Person dies" comes before "Now".
   */
  years: number[];
  /** Every Moment with its resolved Year, in the order given. */
  moments: MomentProjection[];
  streams: StreamProjection<S>[];
  yearly: YearProjection[];
  /** Each Person's age in every Year, aligned with `years`. */
  ages: { personId: string; ages: number[] }[];
}

export function projectScenario<S extends StreamInput>(
  scenario: ScenarioInput<S>,
): ScenarioProjection<S> {
  const moments = resolveMoments(scenario.moments);
  const momentYears = new Map<string, number>();
  for (const { id, year } of moments) {
    if (year !== null) momentYears.set(id, year);
  }
  const timeline = timelineOf(scenario, momentYears);
  const years = timeline ? range(timeline.now, timeline.lastPersonDies) : [];
  const streams = scenario.streams.map((stream) => {
    const resolved = resolveYears(stream, momentYears);
    const firstYear = resolved?.firstYear ?? null;
    const lastYear = resolved?.lastYear ?? null;
    // An Empty Stream (stops before it starts, or can't be resolved) has no
    // span, so it adds nothing.
    const spanInTimeline =
      firstYear === null ||
      lastYear === null ||
      lastYear < firstYear ||
      timeline === null
        ? null
        : clipToTimeline({ firstYear, lastYear }, timeline);
    return {
      stream,
      firstYear,
      lastYear,
      spanInTimeline,
      yearlyAmounts: years.map((year) =>
        spanInTimeline &&
        year >= spanInTimeline.firstYear &&
        year <= spanInTimeline.lastYear
          ? stream.amountPerYear
          : 0,
      ),
    };
  });

  let balance = scenario.startingBalance;
  const yearly = years.map((year, i) => {
    let income = 0;
    let expense = 0;
    for (const { stream, yearlyAmounts } of streams) {
      if (stream.direction === "income") income += yearlyAmounts[i];
      else expense += yearlyAmounts[i];
    }
    const netChange = income - expense;
    balance += netChange;
    return { year, income, expense, netChange, balance };
  });

  const ages = scenario.people.map((person) => ({
    personId: person.id,
    ages: years.map((year) => year - person.birthYear),
  }));

  return { years, moments, streams, yearly, ages };
}

/**
 * Moments resolve before Streams, in three passes (ADR-0003): Simple
 * Moments have their own Year; a Compared Moment takes the earliest or
 * latest Year of its Simple sources; an Offset Moment counts its Years from
 * its Simple or Compared input. An input that is missing or from the wrong
 * layer is ignored, so the result never depends on the order of Moments and
 * can't loop.
 */
export function resolveMoments(moments: MomentInput[]): MomentProjection[] {
  const simpleYears = new Map<string, number>();
  for (const moment of moments) {
    if ("year" in moment) simpleYears.set(moment.id, moment.year);
  }
  const comparedYears = new Map<string, number | null>();
  for (const moment of moments) {
    if (!("rule" in moment)) continue;
    const sourceYears = moment.sourceIds.flatMap((id) => {
      const year = simpleYears.get(id);
      return year === undefined ? [] : [year];
    });
    comparedYears.set(
      moment.id,
      sourceYears.length === 0
        ? null
        : moment.rule === "earliest"
          ? Math.min(...sourceYears)
          : Math.max(...sourceYears),
    );
  }
  return moments.map((moment) => {
    if ("year" in moment) return { id: moment.id, year: moment.year };
    if ("rule" in moment) {
      return { id: moment.id, year: comparedYears.get(moment.id) ?? null };
    }
    const inputYear =
      simpleYears.get(moment.offsetOf) ?? comparedYears.get(moment.offsetOf);
    return {
      id: moment.id,
      year: inputYear == null ? null : inputYear + moment.years,
    };
  });
}

/** The Timeline: the Years of "Now" and of "Last Person dies", which it runs at and through. */
interface Timeline {
  now: number;
  lastPersonDies: number;
}

/**
 * The Timeline, at "Now" through "Last Person dies". Null when either has no
 * Year, or "Last Person dies" comes before "Now".
 */
function timelineOf(
  { nowMomentId, lastPersonDiesMomentId }: ScenarioInput,
  momentYears: Map<string, number>,
): Timeline | null {
  const now = momentYears.get(nowMomentId);
  const lastPersonDies = momentYears.get(lastPersonDiesMomentId);
  if (now === undefined || lastPersonDies === undefined) return null;
  return now <= lastPersonDies ? { now, lastPersonDies } : null;
}

/** The part of a Stream's Years inside the Timeline, or null for none. */
function clipToTimeline(span: YearSpan, timeline: Timeline): YearSpan | null {
  const firstYear = Math.max(span.firstYear, timeline.now);
  const lastYear = Math.min(span.lastYear, timeline.lastPersonDies);
  return firstYear <= lastYear ? { firstYear, lastYear } : null;
}

/**
 * The Years a Stream's start and stop resolve to, or null if either can't be.
 * An Exclusive start resolves to the Year after its Moment's, an Exclusive
 * stop to the Year before. A Length counts from the other Endpoint's resolved
 * Year, including it.
 */
function resolveYears(
  { start, stop }: StreamInput,
  momentYears: Map<string, number>,
): YearSpan | null {
  const anchorYear = (
    startOrStop: Anchor | Length,
    side: Side,
  ): number | undefined => {
    if (startOrStop.kind !== "moment") return undefined;
    const year = momentYears.get(startOrStop.momentId);
    if (year === undefined || startOrStop.inclusive) return year;
    return side === "start" ? year + 1 : year - 1;
  };
  if (start.kind === "length") {
    const lastYear = anchorYear(stop, "stop");
    if (lastYear === undefined) return null;
    return { firstYear: lastYear - (start.years - 1), lastYear };
  }
  const firstYear = anchorYear(start, "start");
  if (firstYear === undefined) return null;
  if (stop.kind === "length") {
    return { firstYear, lastYear: firstYear + (stop.years - 1) };
  }
  const lastYear = anchorYear(stop, "stop");
  if (lastYear === undefined) return null;
  return { firstYear, lastYear };
}

function range(first: number, last: number): number[] {
  const years: number[] = [];
  for (let year = first; year <= last; year++) years.push(year);
  return years;
}
