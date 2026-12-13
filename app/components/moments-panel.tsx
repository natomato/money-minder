// The Moments panel: every Moment of a Scenario with a colored dot, its name
// and its Year. The owner can add, rename, recolor, move and delete Moments;
// moving a Moment's Year moves every Stream anchored to it on the Chart.
// A Calculated Moment is drawn as an open circle and shows its Year
// read-only with its kind as text ("earliest of Alice dies, Bob dies",
// "2 Years before Last Person dies"). "Now", "Last Person dies" and the
// Death Moments, which the timeline needs, have no Delete: a Death Moment
// goes with its Person.
import { useState } from "react";
import { useFetcher } from "react-router";

import { deletedMomentsMessage } from "~/components/deleted-moments-message";
import { MomentMarker } from "~/components/moment-marker";
import type {
  MomentCalculation,
  ScenarioMoment,
} from "~/models/scenario.server";
import type {
  DeleteRefusal,
  action as momentsAction,
  MomentErrors,
} from "~/routes/scenarios.$scenarioId.moments";
import type { MomentKind } from "~/scenario/edits";
import {
  allowedKinds,
  inputIds,
  momentKind,
  possibleInputs,
} from "~/scenario/edits";
import { MAX_OFFSET_YEARS } from "~/scenario/form-numbers";
import { PALETTE_COLORS } from "~/utils/palette";

// Every Moment's Delete button submits through this one fetcher, so the
// panel can say which Moments went even after the Moment's row is gone.
const DELETE_FETCHER = "delete-moment";

/** What deleting a Moment returns: why it was refused, or what went. */
interface DeleteResult {
  momentId?: string;
  refusal?: DeleteRefusal;
  deletedMoments?: string[];
}

interface MomentsPanelProps {
  scenarioId: string;
  moments: ScenarioMoment[];
  canEdit: boolean;
}

export function MomentsPanel({
  scenarioId,
  moments,
  canEdit,
}: MomentsPanelProps) {
  const action = `/scenarios/${scenarioId}/moments`;
  const sorted = sortMoments(moments);
  const deleted = useFetcher<DeleteResult>({ key: DELETE_FETCHER }).data
    ?.deletedMoments;
  return (
    <section aria-labelledby="moments-heading" className="mb-4">
      <h2 id="moments-heading" className="text-2xl">
        Moments
      </h2>
      {deleted && deleted.length > 0 ? (
        <p role="status" className="text-sm text-slate-700">
          {deletedMomentsMessage(deleted)}
        </p>
      ) : null}
      {sorted.length === 0 ? (
        <p className="text-sm text-slate-500">No Moments yet</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {sorted.map((moment) => (
            <li
              key={moment.id}
              aria-label={moment.name}
              className="flex flex-wrap items-center gap-2"
            >
              {canEdit ? (
                <MomentEditor
                  moment={moment}
                  moments={sorted}
                  action={action}
                />
              ) : (
                <>
                  <MomentMarker
                    moment={moment}
                    aria-hidden
                    className="size-3"
                  />
                  <span>{moment.name}</span>
                  {momentKind(moment) !== "simple" ? (
                    <CalculatedYear moment={moment} moments={sorted} />
                  ) : (
                    <span className="text-slate-500">{moment.year}</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        // Remounts, clearing its inputs, once a Moment has been added.
        <AddMoment action={action} moments={sorted} key={moments.length} />
      ) : null}
    </section>
  );
}

/** Moments by Year, then name; one that can't be resolved goes last. */
function sortMoments(moments: ScenarioMoment[]): ScenarioMoment[] {
  return [...moments].sort(
    (a, b) =>
      (a.year ?? Infinity) - (b.year ?? Infinity) ||
      a.name.localeCompare(b.name),
  );
}

/** A Calculated Moment's Year, read-only, with its kind as text. */
function CalculatedYear({
  moment,
  moments,
}: {
  moment: ScenarioMoment;
  moments: ScenarioMoment[];
}) {
  if (!moment.calculation) return null;
  return (
    <>
      <output aria-label="Year" className="text-slate-500">
        {moment.year ?? "no Year"}
      </output>
      <span className="text-sm text-slate-500">
        {calculationLabel(moment.calculation, moments)}
      </span>
    </>
  );
}

/**
 * A Calculated Moment's kind in words: "earliest of Alice dies, Bob dies"
 * or "2 Years before Last Person dies".
 */
function calculationLabel(
  calculation: MomentCalculation,
  moments: ScenarioMoment[],
): string {
  const ids = inputIds(calculation);
  const names = moments.filter((m) => ids.includes(m.id)).map((m) => m.name);
  if (calculation.rule !== "offset") {
    return `${calculation.rule} of ${names.join(", ")}`;
  }
  const years = Math.abs(calculation.years);
  return `${years} ${years === 1 ? "Year" : "Years"} ${
    calculation.years < 0 ? "before" : "after"
  } ${names[0] ?? "a missing Moment"}`;
}

function MomentEditor({
  moment,
  moments,
  action,
}: {
  moment: ScenarioMoment;
  moments: ScenarioMoment[];
  action: string;
}) {
  const save = useFetcher<typeof momentsAction>();
  const remove = useFetcher<DeleteResult>({ key: DELETE_FETCHER });
  const errors: MomentErrors | undefined = save.data?.errors;
  const deletedWithSave =
    save.data && "deletedMoments" in save.data ? save.data.deletedMoments : [];
  const refusal =
    remove.data?.momentId === moment.id ? remove.data.refusal : undefined;
  const { calculation } = moment;
  return (
    <>
      <save.Form
        method="post"
        action={action}
        className="flex flex-wrap items-center gap-2"
        // A key per stored value resets the inputs after each saved change.
        key={JSON.stringify([
          moment.name,
          moment.color,
          moment.year,
          calculation,
        ])}
      >
        <input type="hidden" name="intent" value="update" />
        <input type="hidden" name="momentId" value={moment.id} />
        <MomentMarker moment={moment} aria-hidden className="size-3" />
        {momentKind(moment) !== "simple" ? (
          <CalculatedYear moment={moment} moments={moments} />
        ) : null}
        <MomentInputs moment={moment} moments={moments} errors={errors} />
        <button type="submit" className={BUTTON}>
          Save
        </button>
      </save.Form>
      {isTimelineMoment(moment) ? null : (
        <remove.Form method="post" action={action}>
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="momentId" value={moment.id} />
          <button type="submit" className={BUTTON}>
            Delete
          </button>
        </remove.Form>
      )}
      {refusal ? <DeleteRefused refusal={refusal} /> : null}
      {deletedWithSave.length > 0 ? (
        <p role="status" className="basis-full text-sm text-slate-700">
          {deletedMomentsMessage(deletedWithSave)}
        </p>
      ) : null}
    </>
  );
}

/** Whether the timeline needs this Moment: "Now", "Last Person dies" or a Death Moment. */
function isTimelineMoment(moment: ScenarioMoment) {
  return moment.timeline !== null || moment.deathOf !== null;
}

/** Why a Moment wasn't deleted, with every Stream and Moment that uses it. */
function DeleteRefused({ refusal }: { refusal: DeleteRefusal }) {
  return (
    <div role="alert" className="basis-full text-sm text-red-700">
      {refusal.usedBy.length > 0 ? (
        <>
          {refusal.message}:
          <ul aria-label="Used by" className="list-disc pl-5">
            {refusal.usedBy.map((use) => (
              <li key={use}>{use}</li>
            ))}
          </ul>
        </>
      ) : (
        refusal.message
      )}
    </div>
  );
}

function AddMoment({
  action,
  moments,
}: {
  action: string;
  moments: ScenarioMoment[];
}) {
  const add = useFetcher<typeof momentsAction>();
  const errors: MomentErrors | undefined = add.data?.errors;
  return (
    <add.Form
      method="post"
      action={action}
      aria-label="Add a Moment"
      className="mt-2 flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="intent" value="add" />
      <MomentInputs moments={moments} errors={errors} />
      <button type="submit" className={BUTTON}>
        Add Moment
      </button>
    </add.Form>
  );
}

/** The Rule select's choice: a Simple Moment, or how a Calculated Moment gets its Year. */
type Rule = "simple" | MomentCalculation["rule"];

/** The kind of Moment each Rule makes. */
const KIND_OF_RULE: Record<Rule, MomentKind> = {
  simple: "simple",
  earliest: "compared",
  latest: "compared",
  offset: "offset",
};

/**
 * Name, color and rule inputs, filled from a Moment when editing one. A
 * Simple Moment ("Simple, in a Year") gets a Year input; a Compared Moment
 * ("earliest of", "latest of") a choice of Simple Moments; an Offset Moment
 * ("Years before or after") a number of Years, before or after, and one
 * Simple or Compared Moment. Rules the edit module forbids for this Moment
 * are disabled, and only the Moments it allows as inputs are offered
 * (ADR-0003).
 */
function MomentInputs({
  moment,
  moments,
  errors,
}: {
  moment?: ScenarioMoment;
  moments: ScenarioMoment[];
  errors?: MomentErrors;
}) {
  const calculation = moment?.calculation ?? null;
  const [rule, setRule] = useState<Rule>(calculation?.rule ?? "simple");
  const id = moment?.id ?? null;
  const kinds = allowedKinds(moments, id);
  const isAllowed = (option: Rule) => kinds.includes(KIND_OF_RULE[option]);
  const comparable = possibleInputs(moments, id, "compared");
  const inputs = inputIds(calculation);
  return (
    <>
      <label className="flex items-center gap-1 text-sm">
        Name
        <input
          name="name"
          defaultValue={moment?.name}
          required
          aria-invalid={errors?.name ? true : undefined}
          className={INPUT}
        />
      </label>
      {moment?.timeline === "lastPersonDies" && moment.calculation ? (
        // Always the latest of the Death Moments: adding and removing People
        // changes its sources, not the owner.
        <>
          <input type="hidden" name="rule" value="latest" />
          {inputIds(moment.calculation).map((id) => (
            <input key={id} type="hidden" name="sourceId" value={id} />
          ))}
        </>
      ) : (
        <>
          <span className="flex items-center gap-1 text-sm">
            <span aria-hidden>Rule</span>
            <select
              aria-label="Rule"
              name="rule"
              value={rule}
              onChange={(event) => setRule(event.target.value as Rule)}
              className={INPUT}
            >
              <option value="simple" disabled={!isAllowed("simple")}>
                Simple, in a Year
              </option>
              <option value="earliest" disabled={!isAllowed("earliest")}>
                earliest of
              </option>
              <option value="latest" disabled={!isAllowed("latest")}>
                latest of
              </option>
              <option value="offset" disabled={!isAllowed("offset")}>
                Years before or after
              </option>
            </select>
          </span>
          {rule === "simple" ? (
            <label className="flex items-center gap-1 text-sm">
              Year
              <input
                name="year"
                type="number"
                step={1}
                defaultValue={
                  calculation ? undefined : (moment?.year ?? undefined)
                }
                required
                aria-invalid={errors?.year ? true : undefined}
                className={`${INPUT} w-20`}
              />
            </label>
          ) : rule === "offset" ? (
            <OffsetInputs
              offset={calculation?.rule === "offset" ? calculation : undefined}
              candidates={possibleInputs(moments, id, "offset")}
              errors={errors}
            />
          ) : (
            <fieldset
              aria-invalid={errors?.sources ? true : undefined}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <legend className="sr-only">Calculated from</legend>
              {comparable.length > 0 ? (
                comparable.map((candidate) => (
                  <label key={candidate.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      name="sourceId"
                      value={candidate.id}
                      defaultChecked={inputs.includes(candidate.id)}
                    />
                    {candidate.name}
                  </label>
                ))
              ) : (
                <span className="text-slate-500">
                  Add a Simple Moment first
                </span>
              )}
            </fieldset>
          )}
        </>
      )}
      <label className="flex items-center gap-1 text-sm">
        Color
        <select
          name="color"
          defaultValue={moment?.color ?? "DEFAULT"}
          className={INPUT}
        >
          {PALETTE_COLORS.map((color) => (
            <option key={color} value={color}>
              {color.toLowerCase().replace("_", " ")}
            </option>
          ))}
        </select>
      </label>
      {errors ? (
        <span role="alert" className="text-sm text-red-700">
          {Object.values(errors).join(". ")}
        </span>
      ) : null}
    </>
  );
}

/**
 * An Offset Moment's inputs: how many Years, before or after, and which
 * Simple or Compared Moment it counts from.
 */
function OffsetInputs({
  offset,
  candidates,
  errors,
}: {
  offset?: Extract<MomentCalculation, { rule: "offset" }>;
  candidates: ScenarioMoment[];
  errors?: MomentErrors;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1 text-sm">
      <input
        aria-label="Number of Years"
        name="offsetYears"
        type="number"
        min={0}
        max={MAX_OFFSET_YEARS}
        step={1}
        defaultValue={offset ? Math.abs(offset.years) : undefined}
        required
        aria-invalid={errors?.offset ? true : undefined}
        className={`${INPUT} w-16`}
      />
      <select
        aria-label="Before or after"
        name="offsetDirection"
        defaultValue={offset && offset.years < 0 ? "before" : "after"}
        className={INPUT}
      >
        <option value="before">Years before</option>
        <option value="after">Years after</option>
      </select>
      <select
        aria-label="Counted from"
        name="sourceId"
        defaultValue={offset?.offsetOf}
        required
        aria-invalid={errors?.sources ? true : undefined}
        className={INPUT}
      >
        <option value="">choose a Moment</option>
        {candidates.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name}
          </option>
        ))}
      </select>
    </span>
  );
}

const INPUT = "rounded border border-slate-400 px-1";
const BUTTON =
  "rounded bg-slate-600 px-2 py-1 text-sm text-white hover:bg-blue-500";
