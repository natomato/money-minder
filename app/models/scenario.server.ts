import type { Moment, Prisma, Scenario, Stream, User } from "@prisma/client";

import { prisma } from "~/db.server";
import type {
  Anchor,
  Length,
  ScenarioInput,
  StreamInput,
} from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";

type ScenarioRecord = Prisma.ScenarioGetPayload<{
  include: { people: true; moments: true; streams: true };
}>;

/** A Stream as the projection sees it, carrying its stored row for the UI. */
export type ScenarioStream = StreamInput & { record: Stream };

/** A Scenario with its projection, or undefined if it doesn't exist. */
export async function getScenario(id: Scenario["id"]) {
  const record = await prisma.scenario.findUnique({
    where: { id },
    include: { people: true, moments: true, streams: true },
  });
  if (!record) {
    return { scenario: undefined };
  }
  const projection = projectScenario(toScenarioInput(record));
  const scenario = {
    id: record.id,
    name: record.name,
    people: record.people,
    moments: record.moments,
    ...projection,
  };
  return { scenario };
}

/** One of a Scenario's Streams with the Scenario's Moments, or undefined. */
export async function getStream(
  scenarioId: Scenario["id"],
  streamId: Stream["id"],
) {
  const stream = await prisma.stream.findFirst({
    where: { id: streamId, scenarioId },
    include: { startMoment: true, stopMoment: true },
  });
  return stream ?? undefined;
}

export function getScenariosByOwner(ownerId: User["id"]) {
  return prisma.scenario.findMany({
    where: { ownerId },
    select: { id: true, name: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
}

/** Changes a Stream's name, direction and yearly amount; its start and stop are kept. */
export function updateStream({
  id,
  scenarioId,
  name,
  direction,
  amountPerYear,
}: Pick<Stream, "id" | "scenarioId" | "name" | "amountPerYear"> & {
  direction: StreamInput["direction"];
}) {
  return prisma.stream.updateMany({
    where: { id, scenarioId },
    data: { name, direction, amountPerYear },
  });
}

function toScenarioInput(
  record: ScenarioRecord,
): ScenarioInput<ScenarioStream> {
  return {
    firstYear: record.firstYear,
    lastYear: record.lastYear,
    startingBalance: record.startingBalance,
    people: record.people.map(({ id, birthYear }) => ({ id, birthYear })),
    moments: record.moments.map(({ id, year }) => ({ id, year })),
    streams: record.streams.map((stream) => ({
      id: stream.id,
      direction: stream.direction === "income" ? "income" : "expense",
      amountPerYear: stream.amountPerYear,
      start: toStartOrStop(
        stream.startKind,
        stream.startYear,
        stream.startMomentId,
        stream.startLength,
      ),
      stop: toStartOrStop(
        stream.stopKind,
        stream.stopYear,
        stream.stopMomentId,
        stream.stopLength,
      ),
      record: stream,
    })),
  };
}

// A start or stop that can't be resolved: the projection reports a missing
// Moment as an Invalid Stream, which is what a stored start or stop with a
// missing value should be.
const UNRESOLVABLE: Anchor = { kind: "moment", momentId: "" };

function toStartOrStop(
  kind: string,
  year: number | null,
  momentId: Moment["id"] | null,
  length: number | null,
): Anchor | Length {
  if (kind === "year" && year !== null) return { kind: "year", year };
  if (kind === "moment" && momentId !== null) {
    return { kind: "moment", momentId };
  }
  if (kind === "length" && length !== null) {
    return { kind: "length", years: length };
  }
  return UNRESOLVABLE;
}
