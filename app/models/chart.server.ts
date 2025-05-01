import type { User, Chart, Stream, Moment } from "@prisma/client";

import { prisma } from "~/db.server";
import type { ChartWithElements } from "~/utils/chart";
import { getChartData } from "~/utils/chart";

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
  const chart = getChartData(chartRaw);
  return { chart };
}

export async function getStreamWithData(
  streamId: Stream["id"],
  chartId: Chart["id"],
): Promise<Stream | null> {
  const stream = await prisma.stream.findUnique({
    where: { id: streamId },
    include: {
      startMoment: true,
      stopMoment: true,
    },
  });
  const chart = getChartRaw(chartId);
  return stream;
}

export function getChartsByUser(creatorId: User["id"]) {
  return prisma.chart.findMany({
    where: { creatorId },
    select: { id: true, name: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
}

// Helper function to remove undefined values
const removeUndefined = (obj: Record<string, any>) =>
  Object.fromEntries(Object.entries(obj).filter(([_, v]) => v !== undefined));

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

  console.log('updateData', updateData)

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
