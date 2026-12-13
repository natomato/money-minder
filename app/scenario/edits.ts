// The edit module: the rules for changing a Scenario's Moments and Streams.
// Each edit takes the Scenario's Moments and Streams as they are, plus one
// edit, and returns either the Scenario as it is after the edit or a Refusal
// saying why the rules forbid it. Pure: no database, no UI. The Scenario store
// loads, calls an edit and saves what it returns.
// Vocabulary follows GLOSSARY.md.
import type {
  Anchor,
  CalculatedMomentRule,
  Length,
  MomentInput,
} from "~/scenario/projection";
import { resolveMoments } from "~/scenario/projection";

/** How a Calculated Moment gets its Year from its sources. */
export interface MomentCalculation {
  rule: CalculatedMomentRule;
  sourceIds: string[];
}

/**
 * A Moment as edits see it: a Moment with a fixed Year (`calculation` null)
 * or a Calculated Moment (`year` null).
 */
export interface EditableMoment {
  id: string;
  name: string;
  /** A palette name, shared with Streams. */
  color: string;
  year: number | null;
  calculation: MomentCalculation | null;
}

/** A Stream as edits see it: what it is called, and its start and stop. */
export interface EditableStream {
  id: string;
  name: string;
  start: Anchor | Length;
  stop: Anchor | Length;
}

/** A Scenario's Moments and Streams, and the first Year of its timeline. */
export interface EditableScenario {
  firstYear: number;
  moments: EditableMoment[];
  streams: EditableStream[];
}

/**
 * What the owner sets on a Moment: its name and palette color, and either a
 * fixed Year or a calculation from source Moments.
 */
export type MomentFields = { name: string; color: string } & (
  | { year: number; calculation?: never }
  | { year?: never; calculation: MomentCalculation }
);

/**
 * An edit the rules forbid. Nothing changes; the message says why, for the
 * owner to put right.
 */
export class Refusal {
  constructor(readonly message: string) {}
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
    moments: [...scenario.moments, toEditableMoment(id, fields)],
  };
}

/**
 * Renames, recolors, moves or recalculates one of the Scenario's Moments.
 * Moving it moves every Stream anchored to it, because their Anchors refer
 * to the Moment, not to its Year. Refused when the rules forbid its
 * calculation (see `calculationProblem`).
 */
export function updateMoment(
  scenario: EditableScenario,
  id: string,
  fields: MomentFields,
): EditResult {
  const problem = calculationProblem(scenario, id, fields);
  if (problem) return new Refusal(problem);
  return {
    ...scenario,
    moments: scenario.moments.map((moment) =>
      moment.id === id ? toEditableMoment(id, fields) : moment,
    ),
  };
}

/**
 * Why a Moment (`id`, or null for a new one) can't take these fields, or
 * null when it can. A Calculated Moment needs at least one source, and every
 * source must be another Moment of this Scenario with a fixed Year. A Moment
 * that is a source of a Calculated Moment can't become one itself, so they
 * never nest.
 */
function calculationProblem(
  { moments }: EditableScenario,
  id: string | null,
  { calculation }: MomentFields,
): string | null {
  if (!calculation) return null;
  const sourceIds = new Set(calculation.sourceIds);
  if (sourceIds.size === 0) {
    return "Choose at least one Moment to calculate from";
  }
  if (id !== null && sourceIds.has(id)) {
    return "A Moment can't be calculated from itself";
  }
  const fixedSources = moments.filter(
    (moment) => sourceIds.has(moment.id) && moment.calculation === null,
  );
  if (fixedSources.length !== sourceIds.size) {
    return "A Moment can be calculated only from Moments with a fixed Year";
  }
  if (id === null) return null;
  const usedAsSource = moments.some((moment) =>
    moment.calculation?.sourceIds.includes(id),
  );
  return usedAsSource
    ? "This Moment is a source of a Calculated Moment, so it keeps a fixed Year"
    : null;
}

function toEditableMoment(
  id: string,
  { name, color, year, calculation }: MomentFields,
): EditableMoment {
  return calculation
    ? { id, name, color, year: null, calculation }
    : { id, name, color, year, calculation: null };
}

/** What uses a Moment: the Streams anchored to it and the Calculated Moments it is a source of. */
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
      moment.calculation?.sourceIds.includes(id),
    ),
  };
}

/**
 * Deletes a Moment without moving anything on the Chart:
 * - every Stream end anchored to it becomes a Year Anchor at the Moment's
 *   Year, or at the Scenario's first Year for a Moment with no Year (its
 *   Streams are Invalid Streams, so there is nothing to keep in place);
 * - it is removed from the sources of every Calculated Moment, and one left
 *   with no source becomes a Moment with a fixed Year at the Year it had.
 * Deleting a Moment the Scenario doesn't have changes nothing.
 */
export function deleteMoment(
  scenario: EditableScenario,
  id: string,
): EditResult {
  if (!scenario.moments.some((moment) => moment.id === id)) return scenario;
  const yearBefore = new Map(
    resolveMoments(scenario.moments.map(toMomentInput)).map((m) => [
      m.id,
      m.year,
    ]),
  );
  const yearAnchor: Anchor = {
    kind: "year",
    year: yearBefore.get(id) ?? scenario.firstYear,
  };
  const letGo = (end: Anchor | Length) =>
    isAnchoredTo(end, id) ? yearAnchor : end;

  const moments = scenario.moments.flatMap((moment): EditableMoment[] => {
    if (moment.id === id) return [];
    const { calculation } = moment;
    if (!calculation?.sourceIds.includes(id)) return [moment];
    const year = yearBefore.get(moment.id) ?? null;
    if (calculation.sourceIds.length === 1 && year !== null) {
      return [{ ...moment, year, calculation: null }];
    }
    const sourceIds = calculation.sourceIds.filter((s) => s !== id);
    return [{ ...moment, calculation: { ...calculation, sourceIds } }];
  });
  const streams = scenario.streams.map((stream) => ({
    ...stream,
    start: letGo(stream.start),
    stop: letGo(stream.stop),
  }));
  return { ...scenario, moments, streams };
}

function isAnchoredTo(end: Anchor | Length, id: string) {
  return end.kind === "moment" && end.momentId === id;
}

/**
 * A Moment as the projection resolves it. One with neither a Year nor a
 * calculation can't be resolved: as a Calculated Moment with no sources it
 * has no Year, and Streams anchored to it are Invalid Streams.
 */
export function toMomentInput({
  id,
  year,
  calculation,
}: EditableMoment): MomentInput {
  if (calculation) return { id, ...calculation };
  if (year !== null) return { id, year };
  return { id, rule: "earliest", sourceIds: [] };
}
