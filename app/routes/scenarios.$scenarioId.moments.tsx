// Changes to a Scenario's Moments, posted by the Moments panel. No page of
// its own: after a change the Scenario's loader runs again and the Chart
// re-renders.
import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import invariant from "tiny-invariant";

import type { MomentFields } from "~/models/scenario.server";
import {
  addMoment,
  deleteMoment,
  orNotFound,
  Refusal,
  requireOwner,
  updateMoment,
} from "~/models/scenario.server";
import { EARLIEST_YEAR, LATEST_YEAR, parseYear } from "~/scenario/form-numbers";
import { getUserId } from "~/session.server";
import type { PaletteColor } from "~/utils/palette";
import { isPaletteColor } from "~/utils/palette";

export interface MomentErrors {
  name?: string;
  year?: string;
  color?: string;
  sources?: string;
}

/** Why a Moment can't be deleted, and what uses it. */
export interface DeleteRefusal {
  message: string;
  usedBy: string[];
}

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenarioId } = params;
  const viewer = await getUserId(request);
  await requireOwner(viewer, scenarioId);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const id = formData.get("momentId");

  if (intent === "delete" && typeof id === "string") {
    const deleted = orNotFound(await deleteMoment(viewer, scenarioId, id));
    if (deleted.value instanceof Refusal) {
      const refusal: DeleteRefusal = {
        message: deleted.value.message,
        usedBy: deleted.value.reasons,
      };
      return data({ errors: undefined, refusal }, { status: 400 });
    }
    return data({ errors: undefined });
  }

  const { fields, errors } = parseMomentFields(formData);
  if (!fields) return data({ errors }, { status: 400 });

  let changed;
  if (intent === "add") {
    changed = orNotFound(await addMoment(viewer, scenarioId, fields));
  } else if (intent === "update" && typeof id === "string") {
    changed = orNotFound(await updateMoment(viewer, scenarioId, id, fields));
  } else {
    throw new Response("Bad Request", { status: 400 });
  }
  if (changed.value instanceof Refusal) {
    const errors: MomentErrors = { sources: changed.value.message };
    return data({ errors }, { status: 400 });
  }
  return data({ errors: undefined });
};

function parseMomentFields(
  formData: FormData,
):
  | { fields: MomentFields; errors?: never }
  | { fields?: never; errors: MomentErrors } {
  const name = formData.get("name");
  const year = parseYear(formData.get("year"));
  const color = formData.get("color");
  const rule = formData.get("rule");
  const isCalculated = rule === "earliest" || rule === "latest";
  const sourceIds = formData
    .getAll("sourceId")
    .filter((id): id is string => typeof id === "string");
  const errors: MomentErrors = {};
  if (typeof name !== "string" || name.trim() === "") {
    errors.name = "Name is required";
  }
  if (isCalculated) {
    if (sourceIds.length === 0) {
      errors.sources = "Choose at least one Moment to calculate from";
    }
  } else if (year === undefined) {
    errors.year = `Year must be between ${EARLIEST_YEAR} and ${LATEST_YEAR}`;
  }
  if (!isPaletteColor(color)) {
    errors.color = "Choose a color";
  }
  if (Object.keys(errors).length > 0) return { errors };
  const common = {
    name: (name as string).trim(),
    color: color as PaletteColor,
  };
  return {
    fields: isCalculated
      ? { ...common, calculation: { rule, sourceIds } }
      : { ...common, year: year as number },
  };
}
