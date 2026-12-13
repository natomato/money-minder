import type {
  Moment,
  Person,
  Prisma,
  Scenario,
  Stream,
  User,
} from "@prisma/client";

import { prisma } from "~/db.server";
import type { PersonDetails, ScenarioDetails } from "~/scenario/household-form";
import type {
  Anchor,
  CalculatedMomentRule,
  Length,
  MomentInput,
  ScenarioInput,
  StreamInput,
} from "~/scenario/projection";
import { projectScenario, resolveMoments } from "~/scenario/projection";
import type { StreamFields } from "~/scenario/stream-form";
import { streamProblems } from "~/scenario/stream-form";
import type { PaletteColor } from "~/utils/palette";
import { paletteColor } from "~/utils/palette";

const SCENARIO_INCLUDE = {
  people: { orderBy: { createdAt: "asc" } },
  moments: { include: { sources: true } },
  streams: true,
} satisfies Prisma.ScenarioInclude;

type ScenarioRecord = Prisma.ScenarioGetPayload<{
  include: typeof SCENARIO_INCLUDE;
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
export async function loadScenario(viewer: Viewer, id: Scenario["id"]) {
  const record = await prisma.scenario.findUnique({
    where: { id },
    include: SCENARIO_INCLUDE,
  });
  const access = accessTo(viewer, record);
  if (!record || !access.found) return NOT_FOUND;
  const projection = projectScenario(toScenarioInput(record));
  const resolvedYears = new Map(projection.moments.map((m) => [m.id, m.year]));
  const scenario = {
    id: record.id,
    name: record.name,
    shared: record.shared,
    firstYear: record.firstYear,
    lastYear: record.lastYear,
    startingBalance: record.startingBalance,
    people: record.people,
    ...projection,
    moments: record.moments.map((moment): ScenarioMoment => ({
      id: moment.id,
      name: moment.name,
      color: paletteColor(moment.color, `Moment ${moment.name}`),
      year: resolvedYears.get(moment.id) ?? null,
      calculation: toCalculation(moment),
    })),
  };
  return found(scenario, access.canEdit);
}

/** One of a Scenario's Streams with its start and stop Moments, or not found. */
export async function loadStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  streamId: Stream["id"],
) {
  const access = await scenarioAccess(viewer, scenarioId);
  if (!access.found) return NOT_FOUND;
  const stream = await prisma.stream.findFirst({
    where: { id: streamId, scenarioId },
    include: { startMoment: true, stopMoment: true },
  });
  if (!stream) return NOT_FOUND;
  return found(stream, access.canEdit);
}

/**
 * Whether the viewer can view a Scenario, and edit it; not found when they
 * can't view it.
 */
export async function scenarioAccess(
  viewer: Viewer,
  scenarioId: Scenario["id"],
): Promise<Loaded<null>> {
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { ownerId: true, shared: true },
  });
  return accessTo(viewer, scenario);
}

/**
 * For routes that change a Scenario: a thrown 404, the same as for a missing
 * Scenario, unless the viewer owns it. Routes call this before reading the
 * form, so anyone else gets "not found" for any change, valid or not.
 */
export async function requireOwner(
  viewer: Viewer,
  scenarioId: Scenario["id"],
): Promise<void> {
  const access = orNotFound(await scenarioAccess(viewer, scenarioId));
  if (!access.canEdit) throw new Response("Not Found", { status: 404 });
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
 * It returns a Refusal for a change the rules forbid, which also rolls back.
 * Returns the change's result (that Refusal included), or not found.
 */
export async function changeScenario<T>(
  viewer: Viewer,
  scenarioId: Scenario["id"],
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
      if (result instanceof Refusal) throw result;
      return found(result as T, true);
    });
  } catch (error) {
    if (error === ROLLBACK) return NOT_FOUND;
    if (error instanceof Refusal) return found(error as T, true);
    throw error;
  }
}

/**
 * A change the owner asked for that the rules forbid. Nothing is written;
 * the message says why, for the owner to put right.
 */
export class Refusal {
  constructor(readonly message: string) {}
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
  return changeScenario(viewer, scenarioId, async (tx) => {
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
  return changeScenario(viewer, scenarioId, async (tx) => {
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
  return changeScenario(viewer, scenarioId, async (tx) => {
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
  return changeScenario(viewer, scenarioId, async (tx) => {
    await tx.scenario.update({ where: { id: scenarioId }, data: { shared } });
    return null;
  });
}

/** How a Calculated Moment gets its Year from its sources. */
export interface MomentCalculation {
  rule: CalculatedMomentRule;
  sourceIds: Moment["id"][];
}

/**
 * A Moment as the Moments panel and the Chart see it. `year` is the resolved
 * Year (null for a Calculated Moment that can't be resolved); `calculation`
 * is null for a Moment with a fixed Year.
 */
export interface ScenarioMoment {
  id: Moment["id"];
  name: string;
  color: PaletteColor;
  year: number | null;
  calculation: MomentCalculation | null;
}

/**
 * What the owner sets on a Moment: its name and palette color, and either a
 * fixed Year or a calculation from source Moments.
 */
export type MomentFields = Pick<Moment, "name"> & { color: PaletteColor } & (
    | { year: number; calculation?: never }
    | { year?: never; calculation: MomentCalculation }
  );

/**
 * Adds a Moment to a Scenario. Refused, with a message, when the rules forbid
 * its calculation (see `calculationProblem`).
 */
export function addMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: MomentFields,
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const problem = await calculationProblem(tx, scenarioId, null, fields);
    if (problem) return new Refusal(problem);
    const moment = await tx.moment.create({
      data: { ...momentData(fields), scenarioId },
    });
    await setSources(tx, moment.id, fields);
    return moment;
  });
}

/**
 * Renames, recolors, moves or recalculates a Moment. Moving it moves every
 * Stream anchored to it, because their Anchors refer to the Moment, not to
 * its Year. Refused, with a message, when the rules forbid its calculation
 * (see `calculationProblem`).
 */
export function updateMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
  fields: MomentFields,
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const problem = await calculationProblem(tx, scenarioId, id, fields);
    if (problem) return new Refusal(problem);
    const { count } = await tx.moment.updateMany({
      where: { id, scenarioId },
      data: momentData(fields),
    });
    if (count === 0) return NOT_FOUND;
    await setSources(tx, id, fields);
    return null;
  });
}

/**
 * Deletes a Moment without moving anything on the Chart:
 * - every Stream end anchored to it first becomes a Year Anchor at the
 *   Moment's Year (see below for a Moment with no Year);
 * - it is removed from the sources of every Calculated Moment, and one left
 *   with no source becomes a Moment with a fixed Year at the Year it had.
 */
export function deleteMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const moments = await tx.moment.findMany({
      where: { scenarioId },
      include: { sources: true },
    });
    if (!moments.some((moment) => moment.id === id)) return NOT_FOUND;
    const yearBefore = new Map(
      resolveMoments(moments.map(toMomentInput)).map((m) => [m.id, m.year]),
    );
    // A Moment with no Year (a Calculated Moment that can't be resolved)
    // leaves nothing to keep in place: its Streams are Invalid Streams. Their
    // ends anchored to it still have to let go of it before it's deleted, so
    // they become Year Anchors at the Scenario's first Year.
    const year =
      yearBefore.get(id) ??
      (
        await tx.scenario.findUniqueOrThrow({
          where: { id: scenarioId },
          select: { firstYear: true },
        })
      ).firstYear;

    await tx.stream.updateMany({
      where: { scenarioId, startMomentId: id },
      data: { startKind: "year", startYear: year, startMomentId: null },
    });
    await tx.stream.updateMany({
      where: { scenarioId, stopMomentId: id },
      data: { stopKind: "year", stopYear: year, stopMomentId: null },
    });

    for (const calculated of moments) {
      const sourceIds = calculated.sources.map((s) => s.sourceMomentId);
      if (!sourceIds.includes(id)) continue;
      await tx.momentSource.delete({
        where: {
          calculatedMomentId_sourceMomentId: {
            calculatedMomentId: calculated.id,
            sourceMomentId: id,
          },
        },
      });
      const calculatedYear = yearBefore.get(calculated.id) ?? null;
      if (sourceIds.length === 1 && calculatedYear !== null) {
        await tx.moment.update({
          where: { id: calculated.id },
          data: { rule: null, year: calculatedYear },
        });
      }
    }

    await tx.moment.delete({ where: { id } });
    return null;
  });
}

function momentData({ name, color, year, calculation }: MomentFields) {
  return calculation
    ? { name, color, year: null, rule: calculation.rule }
    : { name, color, year, rule: null };
}

/** Replaces a Moment's sources with those its fields give (none if fixed). */
async function setSources(
  tx: Prisma.TransactionClient,
  id: Moment["id"],
  { calculation }: MomentFields,
) {
  await tx.momentSource.deleteMany({ where: { calculatedMomentId: id } });
  if (!calculation) return;
  await tx.momentSource.createMany({
    data: calculation.sourceIds.map((sourceMomentId) => ({
      calculatedMomentId: id,
      sourceMomentId,
    })),
  });
}

/**
 * Why a Moment (`id`, or null for a new one) can't take these fields, or
 * null when it can. A Calculated Moment needs at least one source, and every
 * source must be another Moment of this Scenario with a fixed Year. A Moment
 * that is a source of a Calculated Moment can't become one itself, so they
 * never nest.
 */
async function calculationProblem(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  id: Moment["id"] | null,
  { calculation }: MomentFields,
): Promise<string | null> {
  if (!calculation) return null;
  const sourceIds = new Set(calculation.sourceIds);
  if (sourceIds.size === 0) {
    return "Choose at least one Moment to calculate from";
  }
  if (id !== null && sourceIds.has(id)) {
    return "A Moment can't be calculated from itself";
  }
  const fixedSources = await tx.moment.count({
    where: { id: { in: [...sourceIds] }, scenarioId, rule: null },
  });
  if (fixedSources !== sourceIds.size) {
    return "A Moment can be calculated only from Moments with a fixed Year";
  }
  if (id === null) return null;
  const usedAsSource = await tx.momentSource.count({
    where: { sourceMomentId: id },
  });
  return usedAsSource === 0
    ? null
    : "This Moment is a source of a Calculated Moment, so it keeps a fixed Year";
}

/** Creates a Scenario with its Household, owned by the user creating it. */
export function createScenario(
  ownerId: User["id"],
  details: ScenarioDetails,
  people: PersonDetails[],
) {
  return prisma.scenario.create({
    data: { ...details, ownerId, people: { create: people } },
    select: { id: true },
  });
}

/**
 * Branches a Scenario the viewer can view (their own, or a shared one) into
 * a new Scenario with this name: a complete copy of its timeline, Household,
 * Moments and Streams, owned by the viewer and private. The copy keeps no
 * reference to its source, so editing either never affects the other: its
 * Calculated Moments and Moment Anchors refer to its own copied Moments.
 * Returns the new Scenario's id, or not found (logged out included).
 */
export async function branchScenario(
  viewer: Viewer,
  sourceId: Scenario["id"],
  name: Scenario["name"],
): Promise<Loaded<{ id: Scenario["id"] }>> {
  if (viewer === undefined) return NOT_FOUND;
  return prisma.$transaction(async (tx) => {
    const source = await tx.scenario.findUnique({
      where: { id: sourceId },
      include: SCENARIO_INCLUDE,
    });
    if (!source || !accessTo(viewer, source).found) return NOT_FOUND;

    const branch = await tx.scenario.create({
      data: {
        name,
        firstYear: source.firstYear,
        lastYear: source.lastYear,
        startingBalance: source.startingBalance,
        ownerId: viewer,
        people: { create: source.people.map(copiedFields) },
      },
      select: { id: true },
    });

    // Each source Moment's id becomes its copy's id.
    const momentIds = new Map<Moment["id"], Moment["id"]>();
    for (const moment of source.moments) {
      const copy = await tx.moment.create({
        data: { ...copiedFields(moment), scenarioId: branch.id },
        select: { id: true },
      });
      momentIds.set(moment.id, copy.id);
    }
    const copyOf = (id: Moment["id"] | null) =>
      id === null ? null : (momentIds.get(id) ?? null);

    await tx.momentSource.createMany({
      data: source.moments.flatMap((moment) =>
        moment.sources.flatMap(({ sourceMomentId }) => {
          const calculatedMomentId = copyOf(moment.id);
          const copiedSourceId = copyOf(sourceMomentId);
          return calculatedMomentId && copiedSourceId
            ? [{ calculatedMomentId, sourceMomentId: copiedSourceId }]
            : [];
        }),
      ),
    });

    await tx.stream.createMany({
      data: source.streams.map((stream) => ({
        ...copiedFields(stream),
        scenarioId: branch.id,
        startMomentId: copyOf(stream.startMomentId),
        stopMomentId: copyOf(stream.stopMomentId),
      })),
    });

    return found(branch, true);
  });
}

// What a copied row gets anew in a Branch rather than from its source.
const NOT_COPIED = [
  "id",
  "scenarioId",
  "createdAt",
  "updatedAt",
  "sources",
] as const;

/**
 * A row's own values, for copying into a Branch: without its id, its
 * Scenario, its timestamps or its loaded relations. Every other column is
 * copied, so a column added later is copied too.
 */
function copiedFields<T extends object>(row: T) {
  const fields: Record<string, unknown> = {
    ...(row as Record<string, unknown>),
  };
  for (const key of NOT_COPIED) delete fields[key];
  return fields as Omit<T, (typeof NOT_COPIED)[number]>;
}

/** Renames a Scenario and changes its timeline and Starting Balance. */
export function changeScenarioDetails(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  details: ScenarioDetails,
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    await tx.scenario.update({ where: { id: scenarioId }, data: details });
    return null;
  });
}

/** Adds a Person to a Scenario's Household. */
export function addPerson(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  person: PersonDetails,
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    await tx.person.create({ data: { ...person, scenarioId } });
    return null;
  });
}

/** Changes the name and birth year of a Person in a Scenario's Household. */
export function updatePerson(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  personId: Person["id"],
  person: PersonDetails,
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const { count } = await tx.person.updateMany({
      where: { id: personId, scenarioId },
      data: person,
    });
    return count > 0 ? null : NOT_FOUND;
  });
}

/** Removes a Person from a Scenario's Household. */
export function removePerson(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  personId: Person["id"],
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const { count } = await tx.person.deleteMany({
      where: { id: personId, scenarioId },
    });
    return count > 0 ? null : NOT_FOUND;
  });
}

function accessTo(
  viewer: Viewer,
  scenario: Pick<Scenario, "ownerId" | "shared"> | null,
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
    moments: record.moments.map(toMomentInput),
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

type MomentRecord = Moment & { sources: { sourceMomentId: Moment["id"] }[] };

function toCalculation(moment: MomentRecord): MomentCalculation | null {
  if (moment.rule !== "earliest" && moment.rule !== "latest") return null;
  return {
    rule: moment.rule,
    sourceIds: moment.sources.map((source) => source.sourceMomentId),
  };
}

// A stored Moment with neither a Year nor a rule can't be resolved: as a
// Calculated Moment with no sources it has no Year, and Streams anchored to
// it are Invalid Streams.
function toMomentInput(moment: MomentRecord): MomentInput {
  const calculation = toCalculation(moment);
  if (calculation) return { id: moment.id, ...calculation };
  if (moment.year !== null) return { id: moment.id, year: moment.year };
  return { id: moment.id, rule: "earliest", sourceIds: [] };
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
