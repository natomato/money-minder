import type { User, Chart, Stream, Moment, Prisma } from "@prisma/client";

import { prisma } from "~/db.server";
import type {
  Anchor,
  Length,
  ScenarioInput,
  StreamInput,
} from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";

type ChartWithElements = Prisma.ChartGetPayload<{
  include: { streams: true; moments: true };
}>;

/** A Stream as the projection sees it, carrying its stored row for the UI. */
export type ChartStream = StreamInput & { record: Stream };

async function getChartRaw(id: Chart["id"]): Promise<ChartWithElements | null> {
  return await prisma.chart.findUnique({
    where: { id },
    include: {
      streams: true,
      moments: true,
    },
  });
}

export async function getChart(id: Chart["id"]) {
  const chartRaw = await getChartRaw(id);
  if (!chartRaw) {
    return { chart: undefined };
  }
  const projection = projectScenario(toScenarioInput(chartRaw));
  const chart = { id: chartRaw.id, name: chartRaw.name, ...projection };
  return { chart };
}

/** The stored row of one of a Chart's Streams, or undefined if either is missing. */
export async function getStream(
  chartId: Chart["id"],
  streamId: Stream["id"],
): Promise<Stream | undefined> {
  const { chart } = await getChart(chartId);
  return chart?.streams.find(({ stream }) => stream.id === streamId)?.stream
    .record;
}

// TEMPORARY adapter from today's Chart rows to the projection's domain shape.
// Removed by the schema rewrite (#9), which stores Streams in this shape.
function toScenarioInput(chart: ChartWithElements): ScenarioInput<ChartStream> {
  return {
    firstYear: chart.startDate.getUTCFullYear(),
    lastYear: chart.stopDate.getUTCFullYear(),
    startingBalance: chart.savings,
    people: [],
    moments: chart.moments.map((m) => ({
      id: m.id,
      year: m.date.getUTCFullYear(),
    })),
    streams: chart.streams.map((record) => ({
      id: record.id,
      direction: record.isIncome ? "income" : "expense",
      amountPerYear: record.amountPerYr,
      ...toStreamEnds(record),
      record,
    })),
  };
}

// An end that can't be resolved: the projection reports a missing Moment as an
// Invalid Stream, which is what a stored row with missing fields should be.
const UNRESOLVABLE: Anchor = { kind: "moment", momentId: "" };

type StreamEnds = Pick<StreamInput, "start" | "stop">;

function toStreamEnds(stream: Stream): StreamEnds {
  const yearAnchor = (date: Date | null): Anchor =>
    date ? { kind: "year", year: date.getUTCFullYear() } : UNRESOLVABLE;
  const momentAnchor = (id: string | null): Anchor =>
    id ? { kind: "moment", momentId: id } : UNRESOLVABLE;
  // The old Duration covered one Year more than its value (start + duration),
  // so Length = Duration + 1 keeps every Stream on the Years it covers today.
  const length: Length | Anchor =
    stream.setDuration === null
      ? UNRESOLVABLE
      : { kind: "length", years: stream.setDuration + 1 };

  const [startKind, stopKind] = stream.streamBoundary.split("_to_");
  const endsByKind: Record<string, StreamEnds> = {
    Date: {
      start: yearAnchor(stream.startDate),
      stop: yearAnchor(stream.stopDate),
    },
    Moment: {
      start: momentAnchor(stream.startMomentId),
      stop: momentAnchor(stream.stopMomentId),
    },
    Duration: { start: length, stop: length },
  };
  return {
    start: endsByKind[startKind]?.start ?? UNRESOLVABLE,
    stop: endsByKind[stopKind]?.stop ?? UNRESOLVABLE,
  };
}

export function getChartsByUser(creatorId: User["id"]) {
  return prisma.chart.findMany({
    where: { creatorId },
    select: { id: true, name: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
}

// Helper function to remove undefined values
const removeUndefined = (obj: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

//TODO: check if this works
export function updateStream({
  id,
  amountPerYr,
  isIncome,
  name,
  color,
  streamBoundary,
  setDuration,
  stopDate,
  startDate,
  startMomentId,
  stopMomentId,
}: Pick<
  Stream,
  | "id"
  | "amountPerYr"
  | "isIncome"
  | "name"
  | "color"
  | "streamBoundary"
  | "setDuration"
  | "stopDate"
  | "startDate"
> & {
  startMomentId: Moment["id"];
  stopMomentId: Moment["id"];
}) {
  const updateData = removeUndefined({
    amountPerYr,
    isIncome,
    name,
    color,
    startDate,
    stopDate,
    setDuration,
    streamBoundary,
  });

  console.log("updateData", updateData);

  if (startMomentId !== undefined) {
    updateData.startMoment = { connect: { id: startMomentId } };
  }

  if (stopMomentId !== undefined) {
    updateData.stopMoment = { connect: { id: stopMomentId } };
  }

  return prisma.stream.update({
    where: { id },
    data: updateData,
  });
}
