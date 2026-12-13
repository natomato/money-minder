import type { Moment, Prisma, Scenario, Stream, User } from "@prisma/client";

import { prisma } from "~/db.server";
import type {
  Anchor,
  Length,
  ScenarioInput,
  StreamInput,
} from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";
import type { StreamFields } from "~/scenario/stream-form";
import { streamProblems } from "~/scenario/stream-form";

type ScenarioRecord = Prisma.ScenarioGetPayload<{
  include: { people: true; moments: true; streams: true };
}>;

/** A Stream as the projection sees it, carrying its stored row for the UI. */
export type ScenarioStream = StreamInput & { record: Stream };

// The Scenario store: every load and change of a Scenario goes through here,
// so the access rules live in one place.
//
// - Loading: the owner can view and edit. Anyone else can view only a shared
//   Scenario. A private Scenario that isn't theirs is "not found", exactly
//   like a missing one, so its existence never leaks.
// - Changing: only the owner. Anyone else, logged out included, gets "not
//   found".

/** The user asking, or undefined when logged out. */
export type Viewer = User["id"] | undefined;

/** A loaded thing, with whether the viewer can edit its Scenario. */
export interface Found<T> {
  found: true;
  value: T;
  canEdit: boolean;
}

/** Missing, or not visible to the viewer: callers must not tell these apart. */
export interface NotFound {
  found: false;
}

export type Loaded<T> = Found<T> | NotFound;

export const NOT_FOUND: NotFound = { found: false };

/** A Scenario with its projection, or not found. */
export async function loadScenario(id: Scenario["id"], viewer: Viewer) {
  const record = await prisma.scenario.findUnique({
    where: { id },
    include: { people: true, moments: true, streams: true },
  });
  const access = accessTo(record, viewer);
  if (!record || !access.found) return NOT_FOUND;
  const projection = projectScenario(toScenarioInput(record));
  const scenario = {
    id: record.id,
    name: record.name,
    shared: record.shared,
    people: record.people,
    moments: record.moments,
    ...projection,
  };
  return found(scenario, access.canEdit);
}

/** One of a Scenario's Streams with its start and stop Moments, or not found. */
export async function loadStream(
  scenarioId: Scenario["id"],
  streamId: Stream["id"],
  viewer: Viewer,
) {
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { ownerId: true, shared: true },
  });
  const access = accessTo(scenario, viewer);
  if (!access.found) return NOT_FOUND;
  const stream = await prisma.stream.findFirst({
    where: { id: streamId, scenarioId },
    include: { startMoment: true, stopMoment: true },
  });
  if (!stream) return NOT_FOUND;
  return found(stream, access.canEdit);
}

/** The Scenarios a user owns, most recently updated first. */
export function listScenariosOwnedBy(ownerId: User["id"]) {
  return prisma.scenario.findMany({
    where: { ownerId },
    select: { id: true, name: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
}

/**
 * Runs `change` against a Scenario in one transaction, only when the viewer
 * owns it, and marks the Scenario as updated. Every change to a Scenario or
 * anything in it goes through here. `change` gets the transaction to write
 * with; it should still scope its writes by `scenarioId`, and returns
 * NOT_FOUND when what it targets isn't in this Scenario, which rolls back.
 * Returns the change's result, or not found.
 */
export async function changeScenario<T>(
  scenarioId: Scenario["id"],
  viewer: Viewer,
  change: (tx: Prisma.TransactionClient) => Promise<T | NotFound>,
): Promise<Loaded<T>> {
  if (viewer === undefined) return NOT_FOUND;
  try {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.scenario.updateMany({
        where: { id: scenarioId, ownerId: viewer },
        data: { updatedAt: new Date() },
      });
      if (count === 0) throw ROLLBACK;
      const result = await change(tx);
      if (result === NOT_FOUND) throw ROLLBACK;
      return found(result as T, true);
    });
  } catch (error) {
    if (error === ROLLBACK) return NOT_FOUND;
    throw error;
  }
}

const ROLLBACK = Symbol("not found: roll back");

/**
 * Thrown when a Stream write breaks the rules every Stream must meet (see
 * `streamProblems`). Callers are expected to check first, so this is a bug.
 */
export class InvalidStreamError extends Error {}

/**
 * Adds a Stream to a Scenario. Refused as not found when a Moment it's
 * anchored to belongs to another Scenario.
 */
export function addStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: StreamFields,
) {
  assertValidStream(fields);
  return changeScenario(scenarioId, viewer, async (tx) => {
    if (!(await momentsAreIn(tx, scenarioId, fields))) return NOT_FOUND;
    return tx.stream.create({
      data: { ...streamColumns(fields), scenarioId },
    });
  });
}

/**
 * Replaces everything about a Stream: its name, color, direction, amount,
 * start and stop. Refused as not found when a Moment it's anchored to
 * belongs to another Scenario.
 */
export function updateStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Stream["id"],
  fields: StreamFields,
) {
  assertValidStream(fields);
  return changeScenario(scenarioId, viewer, async (tx) => {
    if (!(await momentsAreIn(tx, scenarioId, fields))) return NOT_FOUND;
    const { count } = await tx.stream.updateMany({
      where: { id, scenarioId },
      data: streamColumns(fields),
    });
    return count > 0 ? null : NOT_FOUND;
  });
}

/** Deletes a Stream. */
export function deleteStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Stream["id"],
) {
  return changeScenario(scenarioId, viewer, async (tx) => {
    const { count } = await tx.stream.deleteMany({ where: { id, scenarioId } });
    return count > 0 ? null : NOT_FOUND;
  });
}

function assertValidStream(fields: StreamFields) {
  const problems = Object.values(streamProblems(fields));
  if (problems.length > 0) throw new InvalidStreamError(problems.join(". "));
}

/** Whether every Moment the Stream is anchored to is in this Scenario. */
async function momentsAreIn(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  { start, stop }: StreamFields,
) {
  const momentIds = new Set(
    [start, stop].flatMap((end) =>
      end.kind === "moment" ? [end.momentId] : [],
    ),
  );
  if (momentIds.size === 0) return true;
  const count = await tx.moment.count({
    where: { id: { in: [...momentIds] }, scenarioId },
  });
  return count === momentIds.size;
}

/** A Stream's fields as stored: each end is a kind plus that kind's column. */
function streamColumns({ start, stop, ...rest }: StreamFields) {
  return {
    ...rest,
    startKind: start.kind,
    startYear: start.kind === "year" ? start.year : null,
    startMomentId: start.kind === "moment" ? start.momentId : null,
    startLength: start.kind === "length" ? start.years : null,
    stopKind: stop.kind,
    stopYear: stop.kind === "year" ? stop.year : null,
    stopMomentId: stop.kind === "moment" ? stop.momentId : null,
    stopLength: stop.kind === "length" ? stop.years : null,
  };
}

/**
 * Turns sharing on or off. A shared Scenario can be viewed, not edited, by
 * anyone with its link; a private one is "not found" to everyone but its owner.
 */
export function setSharing(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  shared: Scenario["shared"],
) {
  return changeScenario(scenarioId, viewer, async (tx) => {
    await tx.scenario.update({ where: { id: scenarioId }, data: { shared } });
    return null;
  });
}

/** What the owner sets on a Moment: its name, palette color and Year. */
export type MomentFields = Pick<Moment, "name" | "color" | "year">;

/** Adds a Moment to a Scenario. */
export function addMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: MomentFields,
) {
  return changeScenario(scenarioId, viewer, (tx) =>
    tx.moment.create({ data: { ...fields, scenarioId } }),
  );
}

/**
 * Renames, recolors or moves a Moment. Moving it moves every Stream anchored
 * to it, because their Anchors refer to the Moment, not to its Year.
 */
export function updateMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
  fields: MomentFields,
) {
  return changeScenario(scenarioId, viewer, async (tx) => {
    const { count } = await tx.moment.updateMany({
      where: { id, scenarioId },
      data: fields,
    });
    return count > 0 ? null : NOT_FOUND;
  });
}

/**
 * Deletes a Moment without moving anything on the Chart: every Stream end
 * anchored to it first becomes a Year Anchor at the Moment's Year.
 */
export function deleteMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
) {
  return changeScenario(scenarioId, viewer, async (tx) => {
    const moment = await tx.moment.findFirst({ where: { id, scenarioId } });
    if (!moment) return NOT_FOUND;
    await tx.stream.updateMany({
      where: { scenarioId, startMomentId: id },
      data: { startKind: "year", startYear: moment.year, startMomentId: null },
    });
    await tx.stream.updateMany({
      where: { scenarioId, stopMomentId: id },
      data: { stopKind: "year", stopYear: moment.year, stopMomentId: null },
    });
    await tx.moment.delete({ where: { id } });
    return null;
  });
}

function accessTo(
  scenario: Pick<Scenario, "ownerId" | "shared"> | null,
  viewer: Viewer,
): Loaded<null> {
  if (!scenario) return NOT_FOUND;
  const isOwner = viewer !== undefined && scenario.ownerId === viewer;
  if (!isOwner && !scenario.shared) return NOT_FOUND;
  return found(null, isOwner);
}

function found<T>(value: T, canEdit: boolean): Found<T> {
  return { found: true, value, canEdit };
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

/**
 * For routes: the found value and whether it can be edited, or a thrown 404
 * that reads the same for a missing Scenario and one the viewer can't see.
 */
export function orNotFound<T>(loaded: Loaded<T>): Found<T> {
  if (!loaded.found) throw new Response("Not Found", { status: 404 });
  return loaded;
}
