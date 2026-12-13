// The Moments panel: every Moment of a Scenario with a colored dot, its name
// and its Year. The owner can add, rename, recolor, move and delete Moments;
// moving a Moment's Year moves every Stream anchored to it on the Chart.
// A Calculated Moment is drawn as an open circle and shows its Year
// read-only with its rule ("earliest of Alice dies, Bob dies"). "Now", "Last
// Person dies" and the death Moments, which the timeline needs, have no
// Delete: a death Moment goes with its Person.
import { useState } from "react";
import { useFetcher } from "react-router";

import { MomentMarker } from "~/components/moment-marker";
import type { ScenarioMoment } from "~/models/scenario.server";
import type {
  DeleteRefusal,
  action as momentsAction,
  MomentErrors,
} from "~/routes/scenarios.$scenarioId.moments";
import { PALETTE_COLORS } from "~/utils/palette";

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
  return (
    <section aria-labelledby="moments-heading" className="mb-4">
      <h2 id="moments-heading" className="text-2xl">
        Moments
      </h2>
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
                  {moment.calculation ? (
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

/** A Calculated Moment's Year, read-only, with its rule. */
function CalculatedYear({
  moment,
  moments,
}: {
  moment: ScenarioMoment;
  moments: ScenarioMoment[];
}) {
  if (!moment.calculation) return null;
  const { rule, sourceIds } = moment.calculation;
  const sourceNames = moments
    .filter((m) => sourceIds.includes(m.id))
    .map((m) => m.name);
  return (
    <>
      <output aria-label="Year" className="text-slate-500">
        {moment.year ?? "no Year"}
      </output>
      <span className="text-sm text-slate-500">
        {rule} of {sourceNames.join(", ")}
      </span>
    </>
  );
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
  const remove = useFetcher<{ refusal?: DeleteRefusal }>();
  const errors: MomentErrors | undefined = save.data?.errors;
  const refusal = remove.data?.refusal;
  const { calculation } = moment;
  return (
    <>
      <save.Form
        method="post"
        action={action}
        className="flex flex-wrap items-center gap-2"
        // A key per stored value resets the inputs after each saved change.
        key={[
          moment.name,
          moment.color,
          moment.year,
          calculation?.rule,
          calculation?.sourceIds.join(","),
        ].join("|")}
      >
        <input type="hidden" name="intent" value="update" />
        <input type="hidden" name="momentId" value={moment.id} />
        <MomentMarker moment={moment} aria-hidden className="size-3" />
        {calculation ? (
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
    </>
  );
}

/** Whether the timeline needs this Moment: "Now", "Last Person dies" or a death Moment. */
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

type Rule = "fixed" | "earliest" | "latest";

/**
 * Name, color and rule inputs, filled from a Moment when editing one. A
 * fixed Year gets a Year input; "earliest of" and "latest of" get a choice
 * of source Moments, which must have a fixed Year.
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
  const [rule, setRule] = useState<Rule>(moment?.calculation?.rule ?? "fixed");
  const candidates = moments.filter(
    (m) => m.calculation === null && m.id !== moment?.id,
  );
  // A source of a Calculated Moment must keep a fixed Year: no nesting.
  const isSource =
    moment !== undefined &&
    moments.some((m) => m.calculation?.sourceIds.includes(moment.id));
  // "Now" keeps a fixed Year.
  const keepsFixedYear = isSource || moment?.timeline === "now";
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
        // Always the latest of the death Moments: adding and removing People
        // changes its sources, not the owner.
        <>
          <input type="hidden" name="rule" value="latest" />
          {moment.calculation.sourceIds.map((id) => (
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
              <option value="fixed">fixed Year</option>
              <option value="earliest" disabled={keepsFixedYear}>
                earliest of
              </option>
              <option value="latest" disabled={keepsFixedYear}>
                latest of
              </option>
            </select>
          </span>
          {rule === "fixed" ? (
            <label className="flex items-center gap-1 text-sm">
              Year
              <input
                name="year"
                type="number"
                step={1}
                defaultValue={
                  moment?.calculation ? undefined : (moment?.year ?? undefined)
                }
                required
                aria-invalid={errors?.year ? true : undefined}
                className={`${INPUT} w-20`}
              />
            </label>
          ) : (
            <fieldset
              aria-invalid={errors?.sources ? true : undefined}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <legend className="sr-only">Calculated from</legend>
              {candidates.length === 0 ? (
                <span className="text-slate-500">
                  Add a Moment with a fixed Year first
                </span>
              ) : (
                candidates.map((candidate) => (
                  <label key={candidate.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      name="sourceId"
                      value={candidate.id}
                      defaultChecked={moment?.calculation?.sourceIds.includes(
                        candidate.id,
                      )}
                    />
                    {candidate.name}
                  </label>
                ))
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

const INPUT = "rounded border border-slate-400 px-1";
const BUTTON =
  "rounded bg-slate-600 px-2 py-1 text-sm text-white hover:bg-blue-500";
