// The edit module: the rules for changing a Scenario's Moments and Streams.
// Each edit takes the Scenario's Moments and Streams as they are, plus one
// edit, and returns either the Scenario as it is after the edit or a Refusal
// saying why the rules forbid it. Pure: no database, no UI. The Scenario store
// loads, calls an edit and saves what it returns.
// Vocabulary follows GLOSSARY.md.
import type {
  Anchor,
  ComparedMomentRule,
  Length,
  MomentInput,
} from "~/scenario/projection";

/** How a Compared Moment gets its Year: the earliest or latest of Simple Moments. */
export interface Comparison {
  rule: ComparedMomentRule;
  sourceIds: string[];
}

/**
 * How an Offset Moment gets its Year: a signed number of Years (negative
 * for before) from one Simple or Compared Moment.
 */
export interface Offset {
  rule: "offset";
  offsetOf: string;
  years: number;
}

/** How a Calculated Moment gets its Year from other Moments. */
export type MomentCalculation = Comparison | Offset;

/** The Moments a Calculated Moment takes its Year from. */
export function inputIds(calculation: MomentCalculation | null): string[] {
  if (!calculation) return [];
  return calculation.rule === "offset"
    ? [calculation.offsetOf]
    : calculation.sourceIds;
}

/** Which of the three layers a Moment is in (ADR-0003). */
export type MomentLayer = "simple" | "compared" | "offset";

export function layerOf({
  calculation,
}: Pick<EditableMoment, "calculation">): MomentLayer {
  if (!calculation) return "simple";
  return calculation.rule === "offset" ? "offset" : "compared";
}

/**
 * A Moment as edits see it: a Simple Moment (`calculation` null) or a
 * Calculated Moment (`year` null).
 */
export interface EditableMoment {
  id: string;
  name: string;
  /** A palette name, shared with Streams. */
  color: string;
  year: number | null;
  calculation: MomentCalculation | null;
  /**
   * True for a Moment created for a Stream (from a typed Year), which is
   * deleted once nothing uses it; false for one the user created on its own,
   * which stays.
   */
  createdForStream: boolean;
  /**
   * Set for the Moment that starts the timeline ("Now") and the one it runs
   * through ("Last Person dies", the latest of the death Moments); absent for
   * every other Moment.
   */
  timeline?: "now" | "lastPersonDies";
  /** Set for a Person's death Moment: the Person's id. */
  deathOf?: string;
}

/** A Stream as edits see it: what it is called, and its start and stop. */
export interface EditableStream {
  id: string;
  name: string;
  start: Anchor | Length;
  stop: Anchor | Length;
}

/** A Scenario's Moments and Streams. */
export interface EditableScenario {
  moments: EditableMoment[];
  streams: EditableStream[];
}

/**
 * What the owner sets on a Moment: its name and palette color, and either a
 * Year (a Simple Moment) or a calculation from other Moments.
 */
export type MomentFields = { name: string; color: string } & (
  | { year: number; calculation?: never }
  | { year?: never; calculation: MomentCalculation }
);

/**
 * An edit the rules forbid. Nothing changes; the message says why, for the
 * owner to put right, and `reasons` lists anything in the way (for a Moment
 * in use, what uses it).
 */
export class Refusal {
  constructor(
    readonly message: string,
    readonly reasons: string[] = [],
  ) {}
}

/** The Scenario after an edit, or why the edit is refused. */
export type EditResult = EditableScenario | Refusal;

/**
 * Adds a Moment with the id the caller chose for it. Refused when the rules
 * forbid its calculation (see `calculationProblem`).
 */
export function addMoment(
  scenario: EditableScenario,
  { id, ...fields }: MomentFields & { id: string },
): EditResult {
  const problem = calculationProblem(scenario, null, fields);
  if (problem) return new Refusal(problem);
  return {
    ...scenario,
    moments: [
      ...scenario.moments,
      toEditableMoment(id, fields, { createdForStream: false }),
    ],
  };
}

/**
 * Renames, recolors, moves or recalculates one of the Scenario's Moments.
 * Moving it moves every Stream anchored to it, because their Anchors refer
 * to the Moment, not to its Year. Refused when the rules forbid its
 * calculation (see `calculationProblem`). Moments created for a Stream that
 * a new calculation leaves unused are deleted (see
 * `deleteUnusedMomentsCreatedForStreams`).
 */
export function updateMoment(
  scenario: EditableScenario,
  id: string,
  fields: MomentFields,
): EditResult {
  const problem =
    timelineProblem(scenario, id, fields) ??
    calculationProblem(scenario, id, fields);
  if (problem) return new Refusal(problem);
  return deleteUnusedMomentsCreatedForStreams({
    ...scenario,
    moments: scenario.moments.map((moment) =>
      moment.id === id ? toEditableMoment(id, fields, moment) : moment,
    ),
  });
}

/**
 * Why a Moment of the timeline can't take these fields, or null when it can:
 * "Now" keeps a fixed Year, and "Last Person dies" stays the latest of the
 * death Moments.
 */
function timelineProblem(
  { moments }: EditableScenario,
  id: string,
  { calculation }: MomentFields,
): string | null {
  const moment = moments.find((m) => m.id === id);
  if (moment?.timeline === "now" && calculation) {
    return '"Now" keeps a fixed Year';
  }
  if (moment?.timeline === "lastPersonDies") {
    const deathIds = moments.filter((m) => m.deathOf).map((m) => m.id);
    const sourceIds = new Set(inputIds(calculation ?? null));
    const isLatestOfDeaths =
      calculation?.rule === "latest" &&
      sourceIds.size === deathIds.length &&
      deathIds.every((deathId) => sourceIds.has(deathId));
    if (!isLatestOfDeaths) {
      return '"Last Person dies" is always the latest of the death Moments';
    }
  }
  return null;
}

/**
 * Why a Moment (`id`, or null for a new one) can't take these fields, or
 * null when it can. Moments compose in three fixed layers (ADR-0003): a
 * Compared Moment compares one or more Simple Moments; an Offset Moment
 * counts from one Simple or Compared Moment; nothing takes an Offset Moment
 * as its input. A Moment's inputs are other Moments of this Scenario, and a
 * Moment that is an input keeps a layer its users can take.
 */
function calculationProblem(
  { moments }: EditableScenario,
  id: string | null,
  { name, calculation }: MomentFields,
): string | null {
  if (calculation) {
    const ids = new Set(inputIds(calculation));
    if (ids.size === 0) return "Choose at least one Moment to calculate from";
    if (id !== null && ids.has(id)) {
      return "A Moment can't be calculated from itself";
    }
    const inputs = moments.filter((moment) => ids.has(moment.id));
    if (inputs.length !== ids.size) {
      return "A Moment can be calculated only from this Scenario's Moments";
    }
    const offsetInput = inputs.find((input) => layerOf(input) === "offset");
    if (offsetInput) {
      return `${offsetInput.name} is an Offset Moment, and nothing can use an Offset Moment as its input`;
    }
    if (
      calculation.rule !== "offset" &&
      inputs.some((input) => layerOf(input) !== "simple")
    ) {
      return "A Compared Moment compares only Simple Moments";
    }
  }
  if (id === null) return null;
  const layer = layerOf({ calculation: calculation ?? null });
  const users = moments.filter((moment) =>
    inputIds(moment.calculation).includes(id),
  );
  if (layer !== "simple" && users.some((u) => layerOf(u) === "compared")) {
    return `${name} is compared by a Compared Moment, so it stays a Simple Moment`;
  }
  if (layer === "offset" && users.some((u) => layerOf(u) === "offset")) {
    return `${name} is the input of an Offset Moment, so it can't be an Offset Moment itself`;
  }
  return null;
}

/** A Moment with these fields, keeping what it is to its Scenario (`kept`). */
function toEditableMoment(
  id: string,
  { name, color, year, calculation }: MomentFields,
  kept: Pick<EditableMoment, "createdForStream" | "timeline" | "deathOf">,
): EditableMoment {
  const { createdForStream, timeline, deathOf } = kept;
  return {
    id,
    name,
    color,
    ...(calculation
      ? { year: null, calculation }
      : { year, calculation: null }),
    createdForStream,
    ...(timeline && { timeline }),
    ...(deathOf && { deathOf }),
  };
}

/**
 * An Anchor as the Stream editor sets it: a Moment, and whether it is
 * Inclusive, unless the owner leaves that to the default (see
 * `defaultInclusive`).
 */
export interface AnchorChoice {
  kind: "moment";
  momentId: string;
  inclusive?: boolean;
}

/**
 * A Year typed into the Stream editor for an Endpoint. It isn't an Endpoint
 * itself: saving the Stream turns it into a Simple Moment created for the
 * Stream, and the Endpoint becomes an Anchor to that Moment, Inclusive unless
 * the owner chose otherwise.
 */
export interface TypedYear {
  kind: "typedYear";
  year: number;
  inclusive?: boolean;
}

/** What the Stream editor sets an Endpoint to: an Anchor, a Length or a typed Year. */
export type EndpointChoice = AnchorChoice | Length | TypedYear;

/**
 * A Stream as the owner sets it in the Stream editor. Its color is the color
 * of any Moment a typed Year creates.
 */
export interface StreamEdit {
  id: string;
  name: string;
  color: string;
  start: EndpointChoice;
  stop: EndpointChoice;
}

/**
 * Adds a Stream. Each typed Year becomes a Simple Moment created for the
 * Stream (see `momentForTypedYear`), with an id from `newMomentId`. Each
 * Anchor the owner left to the default gets it (see `defaultInclusive`).
 */
export function addStream(
  scenario: EditableScenario,
  edit: StreamEdit,
  newMomentId: () => string,
): EditResult {
  const { stream, moments } = toStream(scenario, edit, newMomentId);
  return {
    moments: [...scenario.moments, ...moments],
    streams: [...scenario.streams, stream],
  };
}

/**
 * Changes a Stream's name and Endpoints. Each typed Year becomes a Simple
 * Moment created for the Stream. An Anchor the owner left to the default
 * keeps its choice while it stays linked to the same Moment, and gets the
 * default (see `defaultInclusive`) when newly linked. Moments created for a Stream that the
 * change leaves unused are deleted (see
 * `deleteUnusedMomentsCreatedForStreams`). Updating a Stream the Scenario
 * doesn't have changes nothing.
 */
export function updateStream(
  scenario: EditableScenario,
  edit: StreamEdit,
  newMomentId: () => string,
): EditResult {
  if (!scenario.streams.some((s) => s.id === edit.id)) return scenario;
  const { stream, moments } = toStream(scenario, edit, newMomentId);
  return deleteUnusedMomentsCreatedForStreams({
    moments: [...scenario.moments, ...moments],
    streams: scenario.streams.map((s) => (s.id === edit.id ? stream : s)),
  });
}

/**
 * Deletes a Stream, and with it every Moment created for a Stream that it
 * leaves unused (see `deleteUnusedMomentsCreatedForStreams`). Deleting a
 * Stream the Scenario doesn't have changes nothing.
 */
export function deleteStream(
  scenario: EditableScenario,
  id: string,
): EditResult {
  if (!scenario.streams.some((s) => s.id === id)) return scenario;
  return deleteUnusedMomentsCreatedForStreams({
    ...scenario,
    streams: scenario.streams.filter((s) => s.id !== id),
  });
}

/**
 * The Simple Moment a Year typed for one side of a Stream becomes: named
 * after the Stream and the side ("Camper loan starts"), in the Stream's
 * color, created for the Stream.
 */
export function momentForTypedYear(
  { name, color }: Pick<StreamEdit, "name" | "color">,
  side: "start" | "stop",
  year: number,
  id: string,
): EditableMoment {
  return {
    id,
    name: `${name} ${side === "start" ? "starts" : "stops"}`,
    color,
    year,
    calculation: null,
    createdForStream: true,
  };
}

/**
 * The Stream an edit sets, and the Moments its typed Years create. Each
 * Anchor gets the owner's choice of Inclusive or Exclusive; failing that,
 * the choice already stored on the Stream when it stays linked to the same
 * Moment; failing that, the default.
 */
function toStream(
  scenario: EditableScenario,
  edit: StreamEdit,
  newMomentId: () => string,
): { stream: EditableStream; moments: EditableMoment[] } {
  const stored = scenario.streams.find((s) => s.id === edit.id);
  const moments: EditableMoment[] = [];
  const newMoment = (side: "start" | "stop", year: number) => {
    const moment = momentForTypedYear(edit, side, year, newMomentId());
    moments.push(moment);
    return moment;
  };
  const endpoint = (side: "start" | "stop"): Anchor | Length => {
    const choice = edit[side];
    if (choice.kind === "length") return choice;
    const momentId =
      choice.kind === "moment"
        ? choice.momentId
        : newMoment(side, choice.year).id;
    const storedEnd = stored?.[side];
    const inclusive =
      choice.inclusive ??
      (storedEnd?.kind === "moment" && storedEnd.momentId === momentId
        ? storedEnd.inclusive
        : defaultInclusive(scenario, edit.id, side, momentId));
    return { kind: "moment", momentId, inclusive };
  };
  const start = endpoint("start");
  const stop = endpoint("stop");
  return {
    stream: { id: edit.id, name: edit.name, start, stop },
    moments,
  };
}

/**
 * Whether a Stream newly linked to a Moment on one side is Inclusive by
 * default (ADR-0004). The first Stream linked to a Moment is Inclusive. A
 * later Stream on the opposite side to the first is Exclusive, so a handover
 * Year counts once; on the same side it is Inclusive. "First" is the first of
 * the Scenario's other Streams, in order, anchored to the Moment, checking
 * its start before its stop.
 */
export function defaultInclusive(
  { streams }: { streams: Pick<EditableStream, "id" | "start" | "stop">[] },
  streamId: string | undefined,
  side: "start" | "stop",
  momentId: string,
): boolean {
  for (const stream of streams) {
    if (stream.id === streamId) continue;
    if (isAnchoredTo(stream.start, momentId)) return side === "start";
    if (isAnchoredTo(stream.stop, momentId)) return side === "stop";
  }
  return true;
}

/**
 * Tidies up after a Stream or Calculated Moment goes: deletes every Moment
 * created for a Stream that nothing uses (see `usesOfMoment`), and repeats,
 * because deleting a Calculated Moment can leave its own sources unused.
 * Moments the user created on their own always stay (see
 * `isDeletedWhenUnused`).
 */
export function deleteUnusedMomentsCreatedForStreams(
  scenario: EditableScenario,
): EditableScenario {
  let current = scenario;
  for (;;) {
    const unused = current.moments.filter(
      (moment) => isDeletedWhenUnused(moment) && !isInUse(current, moment.id),
    );
    if (unused.length === 0) return current;
    const gone = new Set(unused.map((moment) => moment.id));
    current = {
      ...current,
      moments: current.moments.filter((moment) => !gone.has(moment.id)),
    };
  }
}

/**
 * Whether a Moment goes once nothing uses it: only one created for a Stream,
 * and never "Now", "Last Person dies" or a death Moment.
 */
function isDeletedWhenUnused(moment: EditableMoment): boolean {
  return moment.createdForStream && !moment.timeline && !moment.deathOf;
}

function isInUse(scenario: EditableScenario, id: string): boolean {
  const { streams, calculatedMoments } = usesOfMoment(scenario, id);
  return streams.length > 0 || calculatedMoments.length > 0;
}

/** The Moments an edit deleted: those before it that are gone after it, in order. */
export function deletedMoments(
  before: EditableScenario,
  after: EditableScenario,
): EditableMoment[] {
  const kept = new Set(after.moments.map((moment) => moment.id));
  return before.moments.filter((moment) => !kept.has(moment.id));
}

/** What uses a Moment: the Streams anchored to it and the Calculated Moments it is an input of. */
export interface MomentUses {
  streams: EditableStream[];
  calculatedMoments: EditableMoment[];
}

/** Every Stream and Calculated Moment that uses a Moment. */
export function usesOfMoment(
  { moments, streams }: EditableScenario,
  id: string,
): MomentUses {
  return {
    streams: streams.filter(
      ({ start, stop }) => isAnchoredTo(start, id) || isAnchoredTo(stop, id),
    ),
    calculatedMoments: moments.filter((moment) =>
      inputIds(moment.calculation).includes(id),
    ),
  };
}

/**
 * Deletes a Moment nothing uses. Refused when a Stream is anchored to it or
 * it is an input of a Calculated Moment: the Refusal lists every one, so the
 * owner can change them first. Refused too for "Now" and "Last Person dies",
 * which the timeline needs, and for a death Moment, which goes only with its
 * Person (see `removePerson`). Deleting a Calculated Moment also deletes the
 * Moments created for a Stream that it leaves unused (see
 * `deleteUnusedMomentsCreatedForStreams`). Deleting a Moment the Scenario
 * doesn't have changes nothing.
 */
export function deleteMoment(
  scenario: EditableScenario,
  id: string,
): EditResult {
  const moment = scenario.moments.find((m) => m.id === id);
  if (!moment) return scenario;
  if (moment.timeline === "now") {
    return new Refusal(
      '"Now" starts the timeline, so it can be moved but not deleted',
    );
  }
  if (moment.timeline === "lastPersonDies") {
    return new Refusal(
      '"Last Person dies" ends the timeline, so it can\'t be deleted',
    );
  }
  if (moment.deathOf) {
    return new Refusal(
      `${moment.name} is a Person's death Moment, so it goes only when its Person is removed`,
    );
  }
  const reasons = describeUses(usesOfMoment(scenario, id));
  if (reasons.length > 0) {
    return new Refusal(
      `${moment.name} is in use, so it can't be deleted. Change what uses it first`,
      reasons,
    );
  }
  return deleteUnusedMomentsCreatedForStreams({
    ...scenario,
    moments: scenario.moments.filter((m) => m.id !== id),
  });
}

/** Each use of a Moment, as a refusal lists it ("Stream: Pension"). */
function describeUses({ streams, calculatedMoments }: MomentUses): string[] {
  return [
    ...streams.map((stream) => `Stream: ${stream.name}`),
    ...calculatedMoments.map((m) => `Calculated Moment: ${m.name}`),
  ];
}

/**
 * A Person being added: their id, their name, and the Year and palette color
 * of their death Moment.
 */
export interface NewPerson {
  personId: string;
  name: string;
  color: string;
  year: number;
}

/**
 * Adds a Person's death Moment ("Alice dies"), a Simple Moment with the id
 * the caller chose for it, and makes it a source of "Last Person dies", so
 * the timeline runs through the latest death.
 */
export function addPerson(
  scenario: EditableScenario,
  { personId, name, color, year }: NewPerson,
  momentId: string,
): EditResult {
  const death: EditableMoment = {
    id: momentId,
    name: `${name} dies`,
    color,
    year,
    calculation: null,
    createdForStream: false,
    deathOf: personId,
  };
  return {
    ...scenario,
    moments: [
      ...withLastPersonDies(scenario.moments, (ids) => [...ids, momentId]),
      death,
    ],
  };
}

/**
 * Removes a Person's death Moment, and with it its place in "Last Person
 * dies". Refused for the last Person, since the timeline runs through a
 * death, and when anything other than "Last Person dies" uses the death
 * Moment: the Refusal lists what does. A Person without a death Moment
 * changes nothing.
 */
export function removePerson(
  scenario: EditableScenario,
  personId: string,
): EditResult {
  const death = scenario.moments.find((m) => m.deathOf === personId);
  if (!death) return scenario;
  if (scenario.moments.filter((m) => m.deathOf).length <= 1) {
    return new Refusal(
      "A Scenario has at least one Person, so the last can't be removed",
    );
  }
  const { streams, calculatedMoments } = usesOfMoment(scenario, death.id);
  const reasons = describeUses({
    streams,
    calculatedMoments: calculatedMoments.filter(
      (m) => m.timeline !== "lastPersonDies",
    ),
  });
  if (reasons.length > 0) {
    return new Refusal(
      `${death.name} is in use, so its Person can't be removed. Change what uses it first`,
      reasons,
    );
  }
  return {
    ...scenario,
    moments: withLastPersonDies(
      scenario.moments.filter((m) => m.id !== death.id),
      (ids) => ids.filter((id) => id !== death.id),
    ),
  };
}

/** The Moments with the sources of "Last Person dies" changed by `change`. */
function withLastPersonDies(
  moments: EditableMoment[],
  change: (sourceIds: string[]) => string[],
): EditableMoment[] {
  return moments.map((moment) =>
    moment.timeline === "lastPersonDies" &&
    moment.calculation &&
    moment.calculation.rule !== "offset"
      ? {
          ...moment,
          calculation: {
            ...moment.calculation,
            sourceIds: change(moment.calculation.sourceIds),
          },
        }
      : moment,
  );
}

function isAnchoredTo(end: Anchor | Length, id: string) {
  return end.kind === "moment" && end.momentId === id;
}

/**
 * A Moment as the projection resolves it. One with neither a Year nor a
 * calculation can't be resolved: as a Compared Moment with no sources it
 * has no Year, and Streams anchored to it are Empty Streams.
 */
export function toMomentInput({
  id,
  year,
  calculation,
}: EditableMoment): MomentInput {
  if (calculation?.rule === "offset") {
    return { id, offsetOf: calculation.offsetOf, years: calculation.years };
  }
  if (calculation) return { id, ...calculation };
  if (year !== null) return { id, year };
  return { id, rule: "earliest", sourceIds: [] };
}
