import type { User, Chart, Stream, Moment } from "@prisma/client";

import { prisma } from "~/db.server";

export const STREAM_BOUNDARY = {
  Date_to_Date: "Date_to_Date",
  Date_to_Moment: "Date_to_Moment",
  Date_to_Duration: "Date_to_Duration",
  Moment_to_Date: "Moment_to_Date",
  Moment_to_Moment: "Moment_to_Moment",
  Moment_to_Duration: "Moment_to_Duration",
  Duration_to_Date: "Duration_to_Date",
  Duration_to_Moment: "Duration_to_Moment",
};

export function getChart(id: Chart["id"]) {
  console.log('get chart', id);
  return prisma.chart.findUnique({
    where: { id },
    include: {
      streams: true,
      moments: true,
    }
  });
}

export function getChartsByUser(creatorId: User["id"]) {
  return prisma.chart.findMany({
    where: { creatorId },
    select: { id: true, name: true, updatedAt: true, },
    orderBy: { updatedAt: "desc" },
  });
}

type MomentsTable = {
  [id: string]: number
}
function createMapOfMomentsToYear(moments: Array<Moment>): MomentsTable {
  let table = {} as MomentsTable;
  moments.forEach(moment => {
    console.log('moment date: ', typeof moment.date, moment.date)
    table[moment.id] = moment.date.getUTCFullYear();
  });
  return table;
}

export function getYearsBetween(startDate: string | Date, stopDate: string | Date): number[] {
  const start: Date = new Date(startDate);
  const stop: Date = new Date(stopDate);
  const startYear: number = start.getUTCFullYear();
  const stopYear: number = stop.getUTCFullYear();
  const years: number[] = [];

  for (let year: number = startYear; year <= stopYear; year++) {
    years.push(year);
  }

  return years;
}

export function getFirstAndLastYear(stream: Stream, moments: Array<Moment>): {
  firstYear: number,
  lastYear: number,
  error: string | null
} {
  let lastYear = -1;
  let firstYear = -1;
  let error = null;
  let startMomentYr, stopMomentYr;
  const duration = stream.setDuration;
  const boundary = stream.streamBoundary;
  let momentsTable = createMapOfMomentsToYear(moments);

  console.log('getFirstAndLastYear', momentsTable, stream.startDate, typeof stream.startDate);
  // Compute the first and last year
  switch (boundary) {
    case STREAM_BOUNDARY.Date_to_Date:
      if (!stream.startDate || !stream.stopDate) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startDate} and ${stream.stopDate}`
        break;
      }
      firstYear = stream.startDate.getUTCFullYear();
      lastYear = stream.stopDate.getUTCFullYear();
      break;

    case STREAM_BOUNDARY.Date_to_Moment:
      if (!stream.startDate || !stream.stopMomentId) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startDate} and ${stream.stopMomentId}`
        break;
      }
      firstYear = stream.startDate.getUTCFullYear();
      stopMomentYr = momentsTable[stream.stopMomentId];
      if (stopMomentYr) {
        lastYear = stopMomentYr;
      } else {
        error = "Start or stop moment not found when constructing stream boundaries."
      }
      break;

    case STREAM_BOUNDARY.Date_to_Duration:
      if (!stream.startDate || !duration) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startDate} and ${duration}`
        break;
      }
      firstYear = stream.startDate.getUTCFullYear();
      lastYear = firstYear + duration;
      break;

    //TODO:
    case STREAM_BOUNDARY.Moment_to_Date:
      if (!stream.startMomentId || !stream.stopDate) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startMomentId} and ${stream.stopDate}`
        break;
      }
      break;

    case STREAM_BOUNDARY.Moment_to_Moment:
      if (!stream.startMomentId || !stream.stopMomentId) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startMomentId} and ${stream.stopMomentId}`
        break;
      }
      startMomentYr = momentsTable[stream.startMomentId];
      stopMomentYr = momentsTable[stream.stopMomentId];
      if (startMomentYr && stopMomentYr) {
        firstYear = startMomentYr;
        lastYear = stopMomentYr;
      } else {
        error = "Start or stop moment not found when constructing stream boundaries."
      }
      break;

    case STREAM_BOUNDARY.Moment_to_Duration:
      if (!stream.startMomentId || !duration) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${stream.startMomentId} and ${duration}`
        break;
      }
      startMomentYr = momentsTable[stream.startMomentId];
      if (startMomentYr && duration) {
        firstYear = startMomentYr;
        lastYear = startMomentYr + duration;
      } else {
        error = "Start or stop moment not found when constructing stream boundaries."
      }
      break;


    //TODO:
    case STREAM_BOUNDARY.Duration_to_Date:
      if (!duration || !stream.stopDate) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${duration} and ${stream.stopDate}`
        break;
      }
      break;

    //TODO:
    case STREAM_BOUNDARY.Duration_to_Moment:
      if (!duration || !stream.stopMomentId) {
        error = `Stream boundary, ${stream.streamBoundary}, can not be determined between ${duration} and ${stream.stopMomentId}`
        break;
      }
      break;

    default:
      error = `Stream boundary, ${boundary}, did not match any known stream boundary types.`
      break;
  }


  if (error) { return { firstYear, lastYear, error } };

  if (firstYear == -1 || lastYear == -1) {
    error = `Unable to find the start, ${firstYear}, or end, ${lastYear}, date for the ${stream.name}`;
  }
  return { firstYear, lastYear, error };
}
