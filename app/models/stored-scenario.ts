// A Scenario as stored, turned into what the projection and the edit module
// take. Pure: no database access, so it works on rows from any Prisma client.
// Vocabulary follows GLOSSARY.md.
import type { Moment, Prisma, Stream } from "@prisma/client";

import type {
  EditableMoment,
  EditableStream,
  LinkedAnchor,
  MomentCalculation,
  TimelineRole,
} from "~/scenario/edits";
import * as edits from "~/scenario/edits";
import type { Length, ScenarioInput, StreamInput } from "~/scenario/projection";

/**
 * Streams in the order they were added, which the edit module's default for
 * a new Anchor falls back on for Anchors linked at the same place (see
 * `defaultInclusive`).
 */
export const STREAM_ORDER = [
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.StreamOrderByWithRelationInput[];

/** What to load with a Scenario to project it. */
export const SCENARIO_INCLUDE = {
  people: { orderBy: { createdAt: "asc" } },
  moments: { include: { sources: true } },
  streams: { orderBy: STREAM_ORDER },
} satisfies Prisma.ScenarioInclude;

export type ScenarioRecord = Prisma.ScenarioGetPayload<{
  include: typeof SCENARIO_INCLUDE;
}>;

/**
 * A Stream as the projection sees it, with its Anchors as stored (see
 * `LinkedAnchor`) and its stored row, for the UI.
 */
export type ScenarioStream = StreamInput &
  Pick<EditableStream, "start" | "stop"> & { record: Stream };

/** A stored Scenario as the projection takes it. */
export function toScenarioInput(
  record: ScenarioRecord,
): ScenarioInput<ScenarioStream> {
  // A missing "Now" or "Last Person dies" makes an empty timeline.
  const timelineMoment = (timeline: TimelineRole) =>
    record.moments.find((moment) => moment.timeline === timeline)?.id ?? "";
  return {
    nowMomentId: timelineMoment("now"),
    lastPersonDiesMomentId: timelineMoment("lastPersonDies"),
    startingBalance: record.startingBalance,
    people: record.people.map(({ id, birthYear }) => ({ id, birthYear })),
    moments: record.moments.map((moment) =>
      edits.toMomentInput(toEditableMoment(moment)),
    ),
    streams: record.streams.map((stream) => {
      const { id, start, stop } = toEditableStream(stream);
      return {
        id,
        direction: stream.direction === "income" ? "income" : "expense",
        amountPerYear: stream.amountPerYear,
        start,
        stop,
        record: stream,
      };
    }),
  };
}

type MomentRecord = Moment & { sources: { sourceMomentId: Moment["id"] }[] };

/**
 * A stored Moment's calculation: null for a Simple Moment. An Offset Moment
 * whose source or Years are missing gets an input no Moment has, so it can't
 * be resolved.
 */
export function toCalculation(moment: MomentRecord): MomentCalculation | null {
  const sourceIds = moment.sources.map((source) => source.sourceMomentId);
  if (moment.rule === "offset") {
    return {
      rule: "offset",
      offsetOf: moment.offsetYears === null ? "" : (sourceIds[0] ?? ""),
      years: moment.offsetYears ?? 0,
    };
  }
  if (moment.rule !== "earliest" && moment.rule !== "latest") return null;
  return { rule: moment.rule, sourceIds };
}

export function toEditableMoment(moment: MomentRecord): EditableMoment {
  return {
    id: moment.id,
    name: moment.name,
    color: moment.color,
    year: moment.year,
    calculation: toCalculation(moment),
    createdForStream: moment.createdForStream,
    ...(isTimeline(moment.timeline) && { timeline: moment.timeline }),
    ...(moment.deathOfId !== null && { deathOf: moment.deathOfId }),
  };
}

function isTimeline(timeline: string | null): timeline is TimelineRole {
  return timeline === "now" || timeline === "lastPersonDies";
}

export function toEditableStream(stream: Stream): EditableStream {
  return {
    id: stream.id,
    name: stream.name,
    start: toEndpoint(
      stream.startKind,
      stream.startMomentId,
      stream.startInclusive,
      stream.startLinkOrder,
      stream.startLength,
    ),
    stop: toEndpoint(
      stream.stopKind,
      stream.stopMomentId,
      stream.stopInclusive,
      stream.stopLinkOrder,
      stream.stopLength,
    ),
  };
}

// An Endpoint that can't be resolved: the projection reports a missing
// Moment as an Empty Stream, which is what a stored Endpoint with a missing
// value should be.
const UNRESOLVABLE: LinkedAnchor = {
  kind: "moment",
  momentId: "",
  inclusive: true,
  linkOrder: 0,
};

/** A stored Endpoint. An Anchor without a link order counts as linked first. */
function toEndpoint(
  kind: string,
  momentId: Moment["id"] | null,
  inclusive: boolean,
  linkOrder: number | null,
  length: number | null,
): LinkedAnchor | Length {
  if (kind === "moment" && momentId !== null) {
    return { kind: "moment", momentId, inclusive, linkOrder: linkOrder ?? 0 };
  }
  if (kind === "length" && length !== null) {
    return { kind: "length", years: length };
  }
  return UNRESOLVABLE;
}
