// The Moments panel: every Moment of a Scenario with a colored dot, its name
// and its Year. The owner can add, rename, recolor, move and delete Moments;
// moving a Moment's Year moves every Stream anchored to it on the Chart.
import type { Moment } from "@prisma/client";
import { useFetcher } from "react-router";

import type {
  action as momentsAction,
  MomentErrors,
} from "~/routes/scenarios.$scenarioId.moments";
import type { PaletteColor } from "~/utils/palette";
import { PALETTE, PALETTE_CLASSES, paletteColor } from "~/utils/palette";

type MomentRow = Pick<Moment, "id" | "name" | "color" | "year">;

interface MomentsPanelProps {
  scenarioId: string;
  moments: MomentRow[];
  canEdit: boolean;
}

export function MomentsPanel({
  scenarioId,
  moments,
  canEdit,
}: MomentsPanelProps) {
  const action = `/scenarios/${scenarioId}/moments`;
  const sorted = [...moments].sort(
    (a, b) => a.year - b.year || a.name.localeCompare(b.name),
  );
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
              className="flex items-center gap-2"
            >
              {canEdit ? (
                <MomentEditor moment={moment} action={action} />
              ) : (
                <>
                  <Dot
                    color={paletteColor(moment.color, `Moment ${moment.name}`)}
                  />
                  <span>{moment.name}</span>
                  <span className="text-slate-500">{moment.year}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        // Remounts, clearing its inputs, once a Moment has been added.
        <AddMoment action={action} key={moments.length} />
      ) : null}
    </section>
  );
}

function Dot({ color }: { color: PaletteColor }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-3 w-3 shrink-0 rounded-full ${PALETTE_CLASSES[color]}`}
    />
  );
}

function MomentEditor({
  moment,
  action,
}: {
  moment: MomentRow;
  action: string;
}) {
  const save = useFetcher<typeof momentsAction>();
  const remove = useFetcher();
  const color = paletteColor(moment.color, `Moment ${moment.name}`);
  const errors: MomentErrors | undefined = save.data?.errors;
  return (
    <>
      <save.Form
        method="post"
        action={action}
        className="flex flex-wrap items-center gap-2"
        // A key per stored value resets the inputs after each saved change.
        key={`${moment.name}|${moment.color}|${moment.year}`}
      >
        <input type="hidden" name="intent" value="update" />
        <input type="hidden" name="momentId" value={moment.id} />
        <Dot color={color} />
        <MomentInputs moment={moment} errors={errors} />
        <button type="submit" className={BUTTON}>
          Save
        </button>
      </save.Form>
      <remove.Form method="post" action={action}>
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="momentId" value={moment.id} />
        <button type="submit" className={BUTTON}>
          Delete
        </button>
      </remove.Form>
    </>
  );
}

function AddMoment({ action }: { action: string }) {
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
      <MomentInputs errors={errors} />
      <button type="submit" className={BUTTON}>
        Add Moment
      </button>
    </add.Form>
  );
}

/** Name, Year and color inputs, filled from a Moment when editing one. */
function MomentInputs({
  moment,
  errors,
}: {
  moment?: MomentRow;
  errors?: MomentErrors;
}) {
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
      <label className="flex items-center gap-1 text-sm">
        Year
        <input
          name="year"
          type="number"
          step={1}
          defaultValue={moment?.year}
          required
          aria-invalid={errors?.year ? true : undefined}
          className={`${INPUT} w-20`}
        />
      </label>
      <label className="flex items-center gap-1 text-sm">
        Color
        <select
          name="color"
          defaultValue={
            moment ? paletteColor(moment.color, moment.name) : "DEFAULT"
          }
          className={INPUT}
        >
          {Object.keys(PALETTE).map((color) => (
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
