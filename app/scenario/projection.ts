// Scenario projection: turns a Scenario's definitions (timeline, Household,
// Moments, Streams) into what happens in each Year. Pure: no database, no UI.
// Vocabulary follows GLOSSARY.md.

/** What fixes the Year a Stream starts or stops: a Year, or a Moment. */
export type Anchor =
  { kind: "year"; year: number } | { kind: "moment"; momentId: string };

/** How many Years a Stream lasts, counting its first Year; replaces the start or the stop Anchor. */
export interface Length {
  kind: "length";
  years: number;
}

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

export interface MomentInput {
  id: string;
  year: number;
}

export interface PersonInput {
  id: string;
  birthYear: number;
}

export interface ScenarioInput<S extends StreamInput = StreamInput> {
  firstYear: number;
  lastYear: number;
  startingBalance: number;
  people: PersonInput[];
  moments: MomentInput[];
  streams: S[];
}

export interface StreamProjection<S extends StreamInput = StreamInput> {
  stream: S;
  /** The resolved first and last Year; null when they can't be resolved. */
  firstYear: number | null;
  lastYear: number | null;
  isInvalid: boolean;
  /**
   * The part of the Stream that falls within the timeline; null for an
   * Invalid Stream or one entirely outside the timeline.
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

export interface ScenarioProjection<S extends StreamInput = StreamInput> {
  years: number[];
  streams: StreamProjection<S>[];
  yearly: YearProjection[];
  /** Each Person's age in every Year, aligned with `years`. */
  ages: { personId: string; ages: number[] }[];
}

export function projectScenario<S extends StreamInput>(
  scenario: ScenarioInput<S>,
): ScenarioProjection<S> {
  const years = range(scenario.firstYear, scenario.lastYear);
  const momentYears = new Map(scenario.moments.map((m) => [m.id, m.year]));
  const streams = scenario.streams.map((stream) => {
    const resolved = resolveYears(stream, momentYears);
    const firstYear = resolved?.firstYear ?? null;
    const lastYear = resolved?.lastYear ?? null;
    const isInvalid =
      firstYear === null || lastYear === null || lastYear < firstYear;
    const spanInTimeline = isInvalid
      ? null
      : clipToTimeline({ firstYear, lastYear }, scenario);
    return {
      stream,
      firstYear,
      lastYear,
      isInvalid,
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

  return { years, streams, yearly, ages };
}

function clipToTimeline(
  span: YearSpan,
  timeline: { firstYear: number; lastYear: number },
): YearSpan | null {
  const firstYear = Math.max(span.firstYear, timeline.firstYear);
  const lastYear = Math.min(span.lastYear, timeline.lastYear);
  return firstYear <= lastYear ? { firstYear, lastYear } : null;
}

/** The Years a Stream's start and stop resolve to, or null if either can't be. */
function resolveYears(
  { start, stop }: StreamInput,
  momentYears: Map<string, number>,
): YearSpan | null {
  const anchorYear = (startOrStop: Anchor | Length): number | undefined => {
    if (startOrStop.kind === "year") return startOrStop.year;
    if (startOrStop.kind === "moment") {
      return momentYears.get(startOrStop.momentId);
    }
    return undefined;
  };
  if (start.kind === "length") {
    const lastYear = anchorYear(stop);
    if (lastYear === undefined) return null;
    return { firstYear: lastYear - (start.years - 1), lastYear };
  }
  const firstYear = anchorYear(start);
  if (firstYear === undefined) return null;
  if (stop.kind === "length") {
    return { firstYear, lastYear: firstYear + (stop.years - 1) };
  }
  const lastYear = anchorYear(stop);
  if (lastYear === undefined) return null;
  return { firstYear, lastYear };
}

function range(first: number, last: number): number[] {
  const years: number[] = [];
  for (let year = first; year <= last; year++) years.push(year);
  return years;
}
