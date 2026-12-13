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
  Side,
} from "~/scenario/projection";
import { resolveMoments } from "~/scenario/projection";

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

/**
 * A Moment's kind, which is also its layer (ADR-0003): a Simple Moment, a
 * Compared Moment or an Offset Moment.
 */
export type MomentKind = "simple" | "compared" | "offset";

/** The one way to tell a Moment's kind: by its calculation. */
export function momentKind({
  calculation,
}: {
  calculation: MomentCalculation | null;
}): MomentKind {
  if (!calculation) return "simple";
  return calculation.rule === "offset" ? "offset" : "compared";
}

/**
 * What a Moment is to the Timeline: "now" for "Now", which it starts at, and
 * "lastPersonDies" for "Last Person dies", which it runs through.
 */
export type TimelineRole = "now" | "lastPersonDies";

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
   * Set for the Moment that starts the Timeline ("Now") and the one it runs
   * through ("Last Person dies", the latest of the Death Moments); absent for
   * every other Moment.
   */
  timeline?: TimelineRole;
  /** Set for a Person's Death Moment: the Person's id. */
  deathOf?: string;
}

/**
 * An Anchor as a Stream stores it: also when it was linked to its Moment, as
 * its place (`linkOrder`) in the order the Scenario's Anchors were linked.
 * The default for a new Anchor depends on which Stream linked to a Moment
 * first (see `defaultInclusive`).
 */
export interface LinkedAnchor extends Anchor {
  linkOrder: number;
}

/** A Stream as edits see it: what it is called, and its start and stop. */
export interface EditableStream {
  id: string;
  name: string;
  start: LinkedAnchor | Length;
  stop: LinkedAnchor | Length;
}

/** A Scenario's Moments and Streams. */
export interface EditableScenario {
  moments: EditableMoment[];
  streams: EditableStream[];
}

/**
 * What the owner sets on a Moment: its name and palette color (`Color`, for
 * callers that know the palette), and either a Year (a Simple Moment) or a
 * calculation from other Moments.
 */
export type MomentFields<Color extends string = string> = {
  name: string;
  color: Color;
} & (
  | { year: number; calculation?: never }
  | { year?: never; calculation: MomentCalculation }
);

/**
 * An edit the rules forbid. Nothing changes; the message says why, for the
 * owner to put right, and `usedBy` lists what uses the Moment in the way
 * ("Stream: Pension"), if anything does.
 */
export class Refusal {
  constructor(
    readonly message: string,
    readonly usedBy: string[] = [],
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
  return keepingTimeline(
    scenario,
    deleteUnusedMomentsCreatedForStreams({
      ...scenario,
      moments: scenario.moments.map((moment) =>
        moment.id === id ? toEditableMoment(id, fields, moment) : moment,
      ),
    }),
  );
}

/**
 * The Scenario after an edit, unless the edit puts "Last Person dies"
 * before "Now", leaving the Timeline no Years: then a Refusal saying so. An
 * edit to a Scenario already in that state is refused only if it moves the
 * two further apart, so the owner can still put it right.
 */
function keepingTimeline(
  before: EditableScenario,
  after: EditableScenario,
): EditResult {
  const was = timelineYears(before);
  const is = timelineYears(after);
  const overshoot = ({ now, lastPersonDies }: typeof is) =>
    now === null || lastPersonDies === null
      ? 0
      : Math.max(0, now - lastPersonDies);
  if (overshoot(is) <= overshoot(was)) return after;
  return new Refusal(
    `"Last Person dies" (${is.lastPersonDies}) can't come before "Now" (${is.now}): the timeline runs at "Now" through "Last Person dies"`,
  );
}

/** The resolved Years of "Now" and "Last Person dies", null for one with none. */
function timelineYears({ moments }: EditableScenario): {
  now: number | null;
  lastPersonDies: number | null;
} {
  const years = new Map(
    resolveMoments(moments.map(toMomentInput)).map((m) => [m.id, m.year]),
  );
  const yearOf = (role: TimelineRole) => {
    const moment = moments.find((m) => m.timeline === role);
    return moment ? (years.get(moment.id) ?? null) : null;
  };
  return { now: yearOf("now"), lastPersonDies: yearOf("lastPersonDies") };
}

/**
 * Why a Moment of the Timeline can't take these fields, or null when it can:
 * "Last Person dies" stays the latest of the Death Moments. ("Now" staying a
 * Simple Moment is a rule of kinds: see `kindProblem`.)
 */
function timelineProblem(
  { moments }: EditableScenario,
  id: string,
  { calculation }: MomentFields,
): string | null {
  const moment = moments.find((m) => m.id === id);
  if (moment?.timeline === "lastPersonDies") {
    const deathIds = moments.filter((m) => m.deathOf).map((m) => m.id);
    const sourceIds = new Set(inputIds(calculation ?? null));
    const isLatestOfDeaths =
      calculation?.rule === "latest" &&
      sourceIds.size === deathIds.length &&
      deathIds.every((deathId) => sourceIds.has(deathId));
    if (!isLatestOfDeaths) {
      return LAST_PERSON_DIES_RULE;
    }
  }
  return null;
}

const LAST_PERSON_DIES_RULE =
  '"Last Person dies" is always the latest of the Death Moments';

/** The Moments a Moment of each Calculated kind can take as inputs (ADR-0003). */
const INPUT_KINDS: Record<Exclude<MomentKind, "simple">, MomentKind[]> = {
  compared: ["simple"],
  offset: ["simple", "compared"],
};

/** A Moment as the layer rules (ADR-0003) see it. */
type LayeredMoment = Pick<EditableMoment, "id" | "calculation"> & {
  timeline?: TimelineRole | null;
};

/**
 * The Moments a Moment (`id`, or null for a new one) of a Calculated kind
 * can take as inputs: the Scenario's other Moments of a kind it can use.
 */
export function possibleInputs<M extends LayeredMoment>(
  moments: M[],
  id: string | null,
  kind: Exclude<MomentKind, "simple">,
): M[] {
  return moments.filter(
    (moment) =>
      moment.id !== id && INPUT_KINDS[kind].includes(momentKind(moment)),
  );
}

/**
 * The kinds a Moment (`id`, or null for a new one) can take, given what it
 * is to the Timeline and what uses it (see `kindProblem`).
 */
export function allowedKinds(
  moments: LayeredMoment[],
  id: string | null,
): MomentKind[] {
  const kinds: MomentKind[] = ["simple", "compared", "offset"];
  return kinds.filter((kind) => kindProblem(moments, id, "", kind) === null);
}

/**
 * Why a Moment (`id`, or null for a new one) named `name` can't be of this
 * kind, or null when it can. "Now" stays a Simple Moment and "Last Person
 * dies" a Compared Moment. A Moment that is an input keeps a kind its users
 * can take: a Moment a Compared Moment compares stays a Simple Moment, and
 * the input of an Offset Moment can't be an Offset Moment.
 */
function kindProblem(
  moments: LayeredMoment[],
  id: string | null,
  name: string,
  kind: MomentKind,
): string | null {
  if (id === null) return null;
  const moment = moments.find((m) => m.id === id);
  if (moment?.timeline === "now" && kind !== "simple") {
    return '"Now" stays a Simple Moment';
  }
  if (moment?.timeline === "lastPersonDies" && kind !== "compared") {
    return LAST_PERSON_DIES_RULE;
  }
  const users = moments.filter((m) => inputIds(m.calculation).includes(id));
  const forbidden = users.find(
    (user) =>
      !INPUT_KINDS[momentKind(user) as "compared" | "offset"].includes(kind),
  );
  if (!forbidden) return null;
  return momentKind(forbidden) === "compared"
    ? `${name} is compared by a Compared Moment, so it stays a Simple Moment`
    : `${name} is the input of an Offset Moment, so it can't be an Offset Moment itself`;
}

/**
 * Why a Moment (`id`, or null for a new one) can't take these fields, or
 * null when it can. Moments compose in three fixed layers (ADR-0003): a
 * Compared Moment compares one or more Simple Moments; an Offset Moment
 * counts from one Simple or Compared Moment; nothing takes an Offset Moment
 * as its input. A Moment's inputs are other Moments of this Scenario, and a
 * Moment that is an input keeps a kind its users can take (see
 * `kindProblem`).
 */
function calculationProblem(
  { moments }: EditableScenario,
  id: string | null,
  { name, calculation }: MomentFields,
): string | null {
  const kind = momentKind({ calculation: calculation ?? null });
  if (calculation && kind !== "simple") {
    const ids = new Set(inputIds(calculation));
    if (ids.size === 0) return "Choose at least one Moment to calculate from";
    if (id !== null && ids.has(id)) {
      return "A Moment can't be calculated from itself";
    }
    const inputs = moments.filter((moment) => ids.has(moment.id));
    if (inputs.length !== ids.size) {
      return "A Moment can be calculated only from this Scenario's Moments";
    }
    const possible = new Set(
      possibleInputs(moments, id, kind).map((moment) => moment.id),
    );
    const wrongInput = inputs.find((input) => !possible.has(input.id));
    if (wrongInput) {
      return momentKind(wrongInput) === "offset"
        ? `${wrongInput.name} is an Offset Moment, and nothing can use an Offset Moment as its input`
        : "A Compared Moment compares only Simple Moments";
    }
  }
  return kindProblem(moments, id, name, kind);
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
  side: Side,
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
  const moments: EditableMoment[] = [];
  const newMoment = (side: Side, year: number) => {
    const moment = momentForTypedYear(edit, side, year, newMomentId());
    moments.push(moment);
    return moment;
  };
  const stored = scenario.streams.find((s) => s.id === edit.id);
  let nextLinkOrder = nextLinkOrderIn(scenario);
  const endpoint = (side: Side): LinkedAnchor | Length => {
    const choice = edit[side];
    if (choice.kind === "length") return choice;
    const momentId =
      choice.kind === "moment"
        ? choice.momentId
        : newMoment(side, choice.year).id;
    const inclusive =
      choice.inclusive ??
      storedOrDefaultInclusive(scenario, edit.id, side, momentId);
    // An Anchor that stays linked to the same Moment keeps its place in the
    // order of linking; a new link comes after every other.
    const storedEndpoint = stored?.[side];
    const linkOrder =
      storedEndpoint && isAnchoredTo(storedEndpoint, momentId)
        ? storedEndpoint.linkOrder
        : nextLinkOrder++;
    return { kind: "moment", momentId, inclusive, linkOrder };
  };
  const start = endpoint("start");
  const stop = endpoint("stop");
  return {
    stream: { id: edit.id, name: edit.name, start, stop },
    moments,
  };
}

/**
 * Whether an Anchor the owner left to the default is Inclusive: the choice
 * stored on the Stream (`streamId`, or undefined for a new one) while that
 * side stays linked to the same Moment; otherwise the default for a new link
 * (see `defaultInclusive`).
 */
export function storedOrDefaultInclusive(
  scenario: { streams: Pick<EditableStream, "id" | "start" | "stop">[] },
  streamId: string | undefined,
  side: Side,
  momentId: string,
): boolean {
  const stored = scenario.streams.find((s) => s.id === streamId)?.[side];
  if (stored && isAnchoredTo(stored, momentId)) return stored.inclusive;
  return defaultInclusive(scenario, streamId, side, momentId);
}

/**
 * Whether a Stream newly linked to a Moment on one side is Inclusive by
 * default (ADR-0004). The first Stream linked to a Moment is Inclusive. A
 * later Stream on the opposite side to the first is Exclusive, so a handover
 * Year counts once; on the same side it is Inclusive. "First" is the Anchor
 * of the Scenario's other Streams that linked to the Moment first (see
 * `LinkedAnchor`); Anchors that linked at the same place go by the order of
 * Streams, start before stop.
 */
export function defaultInclusive(
  { streams }: { streams: Pick<EditableStream, "id" | "start" | "stop">[] },
  streamId: string | undefined,
  side: Side,
  momentId: string,
): boolean {
  const links = streams
    .filter((stream) => stream.id !== streamId)
    .flatMap((stream) =>
      SIDES.flatMap((linkedSide) => {
        const endpoint = stream[linkedSide];
        return isAnchoredTo(endpoint, momentId)
          ? [{ side: linkedSide, linkOrder: endpoint.linkOrder }]
          : [];
      }),
    );
  // A stable sort keeps the order of Streams for Anchors linked at the same place.
  const [first] = links.sort((a, b) => a.linkOrder - b.linkOrder);
  return first ? first.side === side : true;
}

const SIDES: readonly Side[] = ["start", "stop"];

/** The place in the order of linking that the Scenario's next new Anchor takes. */
function nextLinkOrderIn({ streams }: EditableScenario): number {
  const linkOrders = streams.flatMap(({ start, stop }) =>
    [start, stop].flatMap((endpoint) =>
      endpoint.kind === "moment" ? [endpoint.linkOrder] : [],
    ),
  );
  return Math.max(0, ...linkOrders) + 1;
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
 * and never "Now", "Last Person dies" or a Death Moment.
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
 * which the Timeline needs, and for a Death Moment, which goes only with its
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
      `${moment.name} is a Person's Death Moment, so it goes only when its Person is removed`,
    );
  }
  const usedBy = describeUses(usesOfMoment(scenario, id));
  if (usedBy.length > 0) {
    return new Refusal(
      `${moment.name} is in use, so it can't be deleted. Change what uses it first`,
      usedBy,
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
 * of their Death Moment.
 */
export interface NewPerson {
  personId: string;
  name: string;
  color: string;
  year: number;
}

/**
 * Adds a Person's Death Moment ("Alice dies"), a Simple Moment with the id
 * the caller chose for it, and makes it a source of "Last Person dies", so
 * the Timeline runs through the latest death (see `addPeople`).
 */
export function addPerson(
  scenario: EditableScenario,
  person: NewPerson,
  momentId: string,
): EditResult {
  return addPeople(scenario, [{ person, momentId }]);
}

/**
 * Adds several People's Death Moments at once, as a new Household does (see
 * `addPerson`). Refused when "Last Person dies" would come before "Now",
 * which only the whole Household decides.
 */
export function addPeople(
  scenario: EditableScenario,
  people: { person: NewPerson; momentId: string }[],
): EditResult {
  const deaths = people.map(
    ({
      person: { personId, name, color, year },
      momentId,
    }): EditableMoment => ({
      id: momentId,
      name: `${name} dies`,
      color,
      year,
      calculation: null,
      createdForStream: false,
      deathOf: personId,
    }),
  );
  return keepingTimeline(scenario, {
    ...scenario,
    moments: [
      ...withLastPersonDies(scenario.moments, (ids) => [
        ...ids,
        ...deaths.map((death) => death.id),
      ]),
      ...deaths,
    ],
  });
}

/**
 * Removes a Person's Death Moment, and with it its place in "Last Person
 * dies". Refused for the last Person, since the Timeline runs through a
 * death, and when anything other than "Last Person dies" uses the death
 * Moment: the Refusal lists what does. A Person without a Death Moment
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
  const usedBy = describeUses({
    streams,
    calculatedMoments: calculatedMoments.filter(
      (m) => m.timeline !== "lastPersonDies",
    ),
  });
  if (usedBy.length > 0) {
    return new Refusal(
      `${death.name} is in use, so its Person can't be removed. Change what uses it first`,
      usedBy,
    );
  }
  return keepingTimeline(scenario, {
    ...scenario,
    moments: withLastPersonDies(
      scenario.moments.filter((m) => m.id !== death.id),
      (ids) => ids.filter((id) => id !== death.id),
    ),
  });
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

function isAnchoredTo<A extends Anchor>(
  endpoint: A | Length,
  id: string,
): endpoint is A {
  return endpoint.kind === "moment" && endpoint.momentId === id;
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
