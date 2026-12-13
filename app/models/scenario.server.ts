import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type {
  Moment,
  Person,
  Prisma,
  Scenario,
  Stream,
  User,
} from "@prisma/client";

import { prisma } from "~/db.server";
import type {
  EditableMoment,
  EditableScenario,
  EditableStream,
  EditResult,
  MomentCalculation,
  MomentFields as EditedMomentFields,
} from "~/scenario/edits";
import * as edits from "~/scenario/edits";
import { Refusal } from "~/scenario/edits";
import type { PersonDetails, ScenarioDetails } from "~/scenario/household-form";
import type {
  Anchor,
  Length,
  MomentInput,
  ScenarioInput,
  StreamInput,
} from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";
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

export type { MomentCalculation };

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

// A change the owner asked for that the rules forbid (see the edit module).
export { Refusal };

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
  return { ...rest, ...endColumns({ start, stop }) };
}

function endColumns({ start, stop }: Pick<StreamFields, "start" | "stop">) {
  return {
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
export type MomentFields = EditedMomentFields & { color: PaletteColor };

/**
 * Adds a Moment to a Scenario. Refused, with a message, when the rules forbid
 * its calculation (see `addMoment` in the edit module).
 */
export function addMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: MomentFields,
) {
  const id = randomUUID();
  return changeScenario(viewer, scenarioId, async (tx) => {
    const saved = await editScenario(tx, scenarioId, (scenario) =>
      edits.addMoment(scenario, { ...fields, id }),
    );
    if (saved !== null) return saved;
    return tx.moment.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Renames, recolors, moves or recalculates a Moment. Moving it moves every
 * Stream anchored to it, because their Anchors refer to the Moment, not to
 * its Year. Refused, with a message, when the rules forbid its calculation
 * (see `updateMoment` in the edit module).
 */
export function updateMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
  fields: MomentFields,
) {
  return changeScenario(viewer, scenarioId, (tx) =>
    editScenario(tx, scenarioId, (scenario) =>
      hasMoment(scenario, id)
        ? edits.updateMoment(scenario, id, fields)
        : NOT_FOUND,
    ),
  );
}

/**
 * Deletes a Moment, with what that does to the Streams and Calculated
 * Moments that use it (see `deleteMoment` in the edit module).
 */
export function deleteMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
) {
  return changeScenario(viewer, scenarioId, (tx) =>
    editScenario(tx, scenarioId, (scenario) =>
      hasMoment(scenario, id) ? edits.deleteMoment(scenario, id) : NOT_FOUND,
    ),
  );
}

function hasMoment(scenario: EditableScenario, id: Moment["id"]) {
  return scenario.moments.some((moment) => moment.id === id);
}

/**
 * Loads a Scenario's Moments and Streams, applies one edit from the edit
 * module, and saves the Scenario it returns. Returns the edit's Refusal, or
 * NOT_FOUND when the edit targets something this Scenario doesn't have,
 * without saving anything; null once saved.
 */
async function editScenario(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  edit: (scenario: EditableScenario) => EditResult | NotFound,
): Promise<Refusal | NotFound | null> {
  const record = await tx.scenario.findUniqueOrThrow({
    where: { id: scenarioId },
    select: {
      firstYear: true,
      moments: { include: { sources: true } },
      streams: true,
    },
  });
  const before: EditableScenario = {
    firstYear: record.firstYear,
    moments: record.moments.map(toEditableMoment),
    streams: record.streams.map(toEditableStream),
  };
  const after = edit(before);
  if (after instanceof Refusal || "found" in after) return after;
  await saveEdit(tx, scenarioId, before, after);
  return null;
}

/**
 * Writes what an edit changed, from the Scenario before it to the Scenario
 * after: new and changed Moments and their sources, changed Stream ends, and
 * then deleted Moments, once nothing refers to them.
 */
async function saveEdit(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  before: EditableScenario,
  after: EditableScenario,
) {
  const momentBefore = new Map(before.moments.map((m) => [m.id, m]));
  for (const moment of after.moments) {
    const old = momentBefore.get(moment.id);
    if (!old) {
      await tx.moment.create({
        data: { id: moment.id, ...momentColumns(moment), scenarioId },
      });
    } else if (!isDeepStrictEqual(momentColumns(old), momentColumns(moment))) {
      await tx.moment.update({
        where: { id: moment.id },
        data: momentColumns(moment),
      });
    }
  }
  for (const moment of after.moments) {
    const sourceIds = moment.calculation?.sourceIds ?? [];
    const old = momentBefore.get(moment.id);
    const oldSourceIds = old?.calculation?.sourceIds ?? [];
    if (old && isDeepStrictEqual(oldSourceIds, sourceIds)) continue;
    await tx.momentSource.deleteMany({
      where: { calculatedMomentId: moment.id },
    });
    await tx.momentSource.createMany({
      data: sourceIds.map((sourceMomentId) => ({
        calculatedMomentId: moment.id,
        sourceMomentId,
      })),
    });
  }

  const streamBefore = new Map(before.streams.map((s) => [s.id, s]));
  for (const stream of after.streams) {
    const old = streamBefore.get(stream.id);
    if (!old) continue;
    if (
      isDeepStrictEqual(old.start, stream.start) &&
      isDeepStrictEqual(old.stop, stream.stop)
    ) {
      continue;
    }
    await tx.stream.updateMany({
      where: { id: stream.id, scenarioId },
      data: endColumns(stream),
    });
  }

  const kept = new Set(after.moments.map((m) => m.id));
  const deleted = before.moments.filter((m) => !kept.has(m.id));
  if (deleted.length > 0) {
    await tx.moment.deleteMany({
      where: { id: { in: deleted.map((m) => m.id) }, scenarioId },
    });
  }
}

/** A Moment's own columns: a fixed Year, or a rule (its sources are rows of their own). */
function momentColumns({ name, color, year, calculation }: EditableMoment) {
  return calculation
    ? { name, color, year: null, rule: calculation.rule }
    : { name, color, year, rule: null };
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

function toCalculation(moment: MomentRecord): MomentCalculation | null {
  if (moment.rule !== "earliest" && moment.rule !== "latest") return null;
  return {
    rule: moment.rule,
    sourceIds: moment.sources.map((source) => source.sourceMomentId),
  };
}

function toEditableMoment(moment: MomentRecord): EditableMoment {
  return {
    id: moment.id,
    name: moment.name,
    color: moment.color,
    year: moment.year,
    calculation: toCalculation(moment),
  };
}

function toMomentInput(moment: MomentRecord): MomentInput {
  return edits.toMomentInput(toEditableMoment(moment));
}

function toEditableStream(stream: Stream): EditableStream {
  return {
    id: stream.id,
    name: stream.name,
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
