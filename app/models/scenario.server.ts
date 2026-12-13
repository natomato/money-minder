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
import type { ScenarioStream } from "~/models/stored-scenario";
import {
  SCENARIO_INCLUDE,
  STREAM_ORDER,
  toCalculation,
  toEditableMoment,
  toEditableStream,
  toScenarioInput,
} from "~/models/stored-scenario";
import type {
  EditableMoment,
  EditableScenario,
  EditableStream,
  EditResult,
  MomentCalculation,
  MomentFields,
  StreamEdit,
  TimelineRole,
} from "~/scenario/edits";
import * as edits from "~/scenario/edits";
import { Refusal } from "~/scenario/edits";
import type {
  NewPersonDetails,
  PersonDetails,
  ScenarioDetails,
} from "~/scenario/household-form";
import { projectScenario } from "~/scenario/projection";
import type { StreamFields } from "~/scenario/stream-form";
import { streamProblems } from "~/scenario/stream-form";
import type { PaletteColor } from "~/utils/palette";
import { paletteColor } from "~/utils/palette";

export type { ScenarioStream };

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
    startingBalance: record.startingBalance,
    people: record.people,
    ...projection,
    moments: record.moments.map((moment): ScenarioMoment => ({
      id: moment.id,
      name: moment.name,
      color: paletteColor(moment.color, `Moment ${moment.name}`),
      year: resolvedYears.get(moment.id) ?? null,
      calculation: toCalculation(moment),
      timeline: toEditableMoment(moment).timeline ?? null,
      deathOf: moment.deathOfId,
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

/** What saving a Stream edit did besides the edit itself. */
export interface SavedStreamEdit {
  /** The names of the Moments created for a Stream that the edit left unused, so deleted. */
  deletedMoments: string[];
}

/**
 * Adds a Stream to a Scenario. Each Typed Year becomes a Moment Created for
 * a Stream (see `addStream` in the edit module). Refused when it breaks the
 * rules every Stream must meet (see `streamProblems`), and as not found when
 * a Moment it's anchored to belongs to another Scenario.
 */
export function addStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: StreamFields,
) {
  const id = randomUUID();
  return changeScenario(viewer, scenarioId, (tx) =>
    editScenario(
      tx,
      scenarioId,
      (scenario) =>
        streamRefusal(fields) ??
        (momentsAreIn(scenario, fields)
          ? edits.addStream(scenario, streamEdit(id, fields), randomUUID)
          : NOT_FOUND),
      { id, ...streamDetails(fields) },
    ),
  );
}

/**
 * Replaces everything about a Stream: its name, color, direction, amount,
 * start and stop. Each Typed Year becomes a Moment Created for a Stream, and
 * Moments Created for a Stream that it leaves unused are deleted (see
 * `updateStream` in the edit module). Refused when it breaks the rules every
 * Stream must meet (see `streamProblems`), and as not found when a Moment
 * it's anchored to belongs to another Scenario.
 */
export function updateStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Stream["id"],
  fields: StreamFields,
) {
  return changeScenario(viewer, scenarioId, (tx) =>
    editScenario(
      tx,
      scenarioId,
      (scenario) =>
        streamRefusal(fields) ??
        (hasStream(scenario, id) && momentsAreIn(scenario, fields)
          ? edits.updateStream(scenario, streamEdit(id, fields), randomUUID)
          : NOT_FOUND),
      { id, ...streamDetails(fields) },
    ),
  );
}

/**
 * Deletes a Stream, and every Moment created for a Stream that it leaves
 * unused (see `deleteStream` in the edit module).
 */
export function deleteStream(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Stream["id"],
) {
  return changeScenario(viewer, scenarioId, (tx) =>
    editScenario(tx, scenarioId, (scenario) =>
      hasStream(scenario, id) ? edits.deleteStream(scenario, id) : NOT_FOUND,
    ),
  );
}

/** A Refusal saying which rules every Stream must meet these fields break, or null. */
function streamRefusal(fields: StreamFields): Refusal | null {
  const problems = Object.values(streamProblems(fields));
  return problems.length > 0 ? new Refusal(problems.join(". ")) : null;
}

function hasStream(scenario: EditableScenario, id: Stream["id"]) {
  return scenario.streams.some((stream) => stream.id === id);
}

/** Whether every Moment the Stream is anchored to is in this Scenario. */
function momentsAreIn(
  scenario: EditableScenario,
  { start, stop }: StreamFields,
) {
  return [start, stop].every(
    (endpoint) =>
      endpoint.kind !== "moment" || hasMoment(scenario, endpoint.momentId),
  );
}

function streamEdit(
  id: Stream["id"],
  { name, color, start, stop }: StreamFields,
): StreamEdit {
  return { id, name, color, start, stop };
}

/** A Stream's columns that the edit module leaves to the store. */
interface StreamDetails {
  id: Stream["id"];
  color: string;
  direction: string;
  amountPerYear: number;
}

function streamDetails({
  color,
  direction,
  amountPerYear,
}: StreamFields): Omit<StreamDetails, "id"> {
  return { color, direction, amountPerYear };
}

/**
 * A Stream's Endpoints as stored: each is a kind plus that kind's column,
 * and for an Anchor whether it is Inclusive (true for a Length, unused) and
 * its place in the order of linking.
 */
function endpointColumns({
  start,
  stop,
}: Pick<EditableStream, "start" | "stop">) {
  return {
    startKind: start.kind,
    startMomentId: start.kind === "moment" ? start.momentId : null,
    startInclusive: start.kind === "moment" ? start.inclusive : true,
    startLinkOrder: start.kind === "moment" ? start.linkOrder : null,
    startLength: start.kind === "length" ? start.years : null,
    stopKind: stop.kind,
    stopMomentId: stop.kind === "moment" ? stop.momentId : null,
    stopInclusive: stop.kind === "moment" ? stop.inclusive : true,
    stopLinkOrder: stop.kind === "moment" ? stop.linkOrder : null,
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
 * is null for a Simple Moment.
 */
export interface ScenarioMoment {
  id: Moment["id"];
  name: string;
  color: PaletteColor;
  year: number | null;
  calculation: MomentCalculation | null;
  /** "now" for "Now", "lastPersonDies" for "Last Person dies"; else null. */
  timeline: TimelineRole | null;
  /** For a Person's Death Moment, that Person's id; else null. */
  deathOf: Person["id"] | null;
}

/**
 * Adds a Moment to a Scenario. Refused, with a message, when the rules forbid
 * its calculation (see `addMoment` in the edit module).
 */
export function addMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  fields: MomentFields<PaletteColor>,
) {
  const id = randomUUID();
  return changeScenario(viewer, scenarioId, async (tx) => {
    const saved = await editScenario(tx, scenarioId, (scenario) =>
      edits.addMoment(scenario, { ...fields, id }),
    );
    if (saved instanceof Refusal || saved === NOT_FOUND) return saved;
    return tx.moment.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Renames, recolors, moves or recalculates a Moment. Moving it moves every
 * Stream anchored to it, because their Anchors refer to the Moment, not to
 * its Year. Moments created for a Stream that a new calculation leaves
 * unused are deleted. Refused, with a message, when the rules forbid its
 * calculation (see `updateMoment` in the edit module).
 */
export function updateMoment(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  id: Moment["id"],
  fields: MomentFields<PaletteColor>,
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
 * Deletes a Moment nothing uses, and the Moments created for a Stream that
 * it leaves unused. Refused, listing what uses it, when a Stream or
 * Calculated Moment uses it (see `deleteMoment` in the edit module).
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
 * module, and saves the Scenario it returns, writing `details` to the Stream
 * they name. Returns the edit's Refusal, or NOT_FOUND when the edit targets
 * something this Scenario doesn't have, without saving anything; once
 * saved, the names of the Moments the edit deleted.
 */
async function editScenario(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  edit: (scenario: EditableScenario) => EditResult | NotFound,
  details?: StreamDetails,
): Promise<Refusal | NotFound | SavedStreamEdit> {
  const record = await tx.scenario.findUniqueOrThrow({
    where: { id: scenarioId },
    select: {
      moments: { include: { sources: true } },
      streams: { orderBy: STREAM_ORDER },
    },
  });
  const before: EditableScenario = {
    moments: record.moments.map(toEditableMoment),
    streams: record.streams.map(toEditableStream),
  };
  const after = edit(before);
  if (after instanceof Refusal || "found" in after) return after;
  await saveEdit(tx, scenarioId, before, after, details);
  return {
    deletedMoments: edits.deletedMoments(before, after).map((m) => m.name),
  };
}

/**
 * Writes what an edit changed, from the Scenario before it to the Scenario
 * after: new and changed Moments and their sources, new, changed and deleted
 * Streams (with `details` for the Stream they name), and then deleted
 * Moments, once nothing refers to them.
 */
async function saveEdit(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  before: EditableScenario,
  after: EditableScenario,
  details?: StreamDetails,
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
    const sourceIds = edits.inputIds(moment.calculation);
    const old = momentBefore.get(moment.id);
    const oldSourceIds = edits.inputIds(old?.calculation ?? null);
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
    const own = details?.id === stream.id ? details : undefined;
    const columns = {
      name: stream.name,
      ...(own && {
        color: own.color,
        direction: own.direction,
        amountPerYear: own.amountPerYear,
      }),
      ...endpointColumns(stream),
    };
    if (!old) {
      if (!own) throw new Error(`No details to create Stream ${stream.name}`);
      await tx.stream.create({
        data: { ...columns, ...own, id: stream.id, scenarioId },
      });
    } else if (own || !isDeepStrictEqual(old, stream)) {
      await tx.stream.updateMany({
        where: { id: stream.id, scenarioId },
        data: columns,
      });
    }
  }
  const keptStreams = new Set(after.streams.map((s) => s.id));
  const deletedStreams = before.streams.filter((s) => !keptStreams.has(s.id));
  if (deletedStreams.length > 0) {
    await tx.stream.deleteMany({
      where: { id: { in: deletedStreams.map((s) => s.id) }, scenarioId },
    });
  }

  const deleted = edits.deletedMoments(before, after);
  if (deleted.length > 0) {
    await tx.moment.deleteMany({
      where: { id: { in: deleted.map((m) => m.id) }, scenarioId },
    });
  }
}

/**
 * A Moment's own columns: a Simple Moment's Year, or a Calculated Moment's
 * rule and an Offset Moment's Years (its inputs are rows of their own), and
 * what it is to the timeline.
 */
function momentColumns({
  name,
  color,
  year,
  calculation,
  createdForStream,
  timeline,
  deathOf,
}: EditableMoment) {
  return {
    name,
    color,
    ...(calculation
      ? {
          year: null,
          rule: calculation.rule,
          offsetYears: calculation.rule === "offset" ? calculation.years : null,
        }
      : { year, rule: null, offsetYears: null }),
    createdForStream,
    timeline: timeline ?? null,
    deathOfId: deathOf ?? null,
  };
}

/** The palette color of "Now", "Last Person dies" and the Death Moments. */
const TIMELINE_COLOR: PaletteColor = "DEFAULT";

/**
 * Creates a Scenario with its Household, owned by the user creating it. Its
 * timeline runs at "Now", in the Year `now`, through "Last Person dies",
 * the latest of the People's Death Moments. A Scenario has at least one
 * Person. Refused, creating nothing, when every Person dies before "Now"
 * (see `addPeople` in the edit module).
 */
export async function createScenario(
  ownerId: User["id"],
  details: ScenarioDetails,
  people: NewPersonDetails[],
  now: number = new Date().getFullYear(),
): Promise<{ id: Scenario["id"] } | Refusal> {
  if (people.length === 0) {
    throw new Error("A Scenario has at least one Person");
  }
  try {
    return await createScenarioOrThrow(ownerId, details, people, now);
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}

/** `createScenario`, throwing its Refusal so the transaction rolls back. */
function createScenarioOrThrow(
  ownerId: User["id"],
  details: ScenarioDetails,
  people: NewPersonDetails[],
  now: number,
) {
  return prisma.$transaction(async (tx) => {
    const { id } = await tx.scenario.create({
      data: { ...details, ownerId },
      select: { id: true },
    });
    await tx.moment.createMany({
      data: [
        {
          name: "Now",
          color: TIMELINE_COLOR,
          year: now,
          timeline: "now",
          scenarioId: id,
        },
        {
          name: "Last Person dies",
          color: TIMELINE_COLOR,
          rule: "latest",
          timeline: "lastPersonDies",
          scenarioId: id,
        },
      ],
    });
    const added = await addPeopleWithDeathMoments(tx, id, people);
    if (added instanceof Refusal) throw added;
    return { id };
  });
}

/**
 * Adds People, in order, each with a Death Moment that joins "Last Person
 * dies". Returns the edit's Refusal when "Last Person dies" would come before
 * "Now" (see `addPeople` in the edit module); the caller rolls back the
 * People it created.
 */
async function addPeopleWithDeathMoments(
  tx: Prisma.TransactionClient,
  scenarioId: Scenario["id"],
  people: NewPersonDetails[],
) {
  const added: Parameters<typeof edits.addPeople>[1] = [];
  for (const { deathYear, ...person } of people) {
    const { id: personId } = await tx.person.create({
      data: { ...person, scenarioId },
      select: { id: true },
    });
    added.push({
      person: {
        personId,
        name: person.name,
        color: TIMELINE_COLOR,
        year: deathYear,
      },
      momentId: randomUUID(),
    });
  }
  return editScenario(tx, scenarioId, (scenario) =>
    edits.addPeople(scenario, added),
  );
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
        startingBalance: source.startingBalance,
        ownerId: viewer,
      },
      select: { id: true },
    });

    // Each source Person's id becomes its copy's id.
    const personIds = new Map<Person["id"], Person["id"]>();
    for (const person of source.people) {
      const copy = await tx.person.create({
        data: { ...copiedFields(person), scenarioId: branch.id },
        select: { id: true },
      });
      personIds.set(person.id, copy.id);
    }

    // Each source Moment's id becomes its copy's id. A Death Moment's copy
    // is the Death Moment of its Person's copy.
    const momentIds = new Map<Moment["id"], Moment["id"]>();
    for (const moment of source.moments) {
      const copy = await tx.moment.create({
        data: {
          ...copiedFields(moment),
          deathOfId:
            moment.deathOfId === null
              ? null
              : (personIds.get(moment.deathOfId) ?? null),
          scenarioId: branch.id,
        },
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

/** Renames a Scenario and changes its Starting Balance. */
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

/**
 * Adds a Person to a Scenario's Household, with a Death Moment in
 * `deathYear` that joins "Last Person dies" (see `addPerson` in the edit
 * module). Refused when "Last Person dies" would come before "Now".
 */
export function addPerson(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  person: NewPersonDetails,
) {
  return changeScenario(viewer, scenarioId, (tx) =>
    addPeopleWithDeathMoments(tx, scenarioId, [person]),
  );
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

/**
 * Removes a Person from a Scenario's Household, with their Death Moment.
 * Refused for the last Person, and, listing what uses it, when anything but
 * "Last Person dies" uses the Death Moment (see `removePerson` in the edit
 * module).
 */
export function removePerson(
  viewer: Viewer,
  scenarioId: Scenario["id"],
  personId: Person["id"],
) {
  return changeScenario(viewer, scenarioId, async (tx) => {
    const person = await tx.person.findFirst({
      where: { id: personId, scenarioId },
      select: { id: true },
    });
    if (!person) return NOT_FOUND;
    const edited = await editScenario(tx, scenarioId, (scenario) =>
      edits.removePerson(scenario, personId),
    );
    if (edited instanceof Refusal || edited === NOT_FOUND) return edited;
    await tx.person.delete({ where: { id: personId } });
    return null;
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

/**
 * For routes: the found value and whether it can be edited, or a thrown 404
 * that reads the same for a missing Scenario and one the viewer can't see.
 */
export function orNotFound<T>(loaded: Loaded<T>): Found<T> {
  if (!loaded.found) throw new Response("Not Found", { status: 404 });
  return loaded;
}
