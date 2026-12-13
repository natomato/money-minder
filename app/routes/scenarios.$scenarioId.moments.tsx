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
  updateMoment,
} from "~/models/scenario.server";
import { getUserId } from "~/session.server";
import { PALETTE } from "~/utils/palette";

export interface MomentErrors {
  name?: string;
  year?: string;
  color?: string;
  sources?: string;
}

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenarioId } = params;
  const viewer = await getUserId(request);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const id = formData.get("momentId");

  if (intent === "delete" && typeof id === "string") {
    orNotFound(await deleteMoment(viewer, scenarioId, id));
    return data({ errors: undefined });
  }

  const { fields, errors } = parseMomentFields(formData);
  if (!fields) return data({ errors }, { status: 400 });

  if (intent === "add") {
    orNotFound(await addMoment(viewer, scenarioId, fields));
    return data({ errors: undefined });
  }
  if (intent === "update" && typeof id === "string") {
    orNotFound(await updateMoment(viewer, scenarioId, id, fields));
    return data({ errors: undefined });
  }
  throw new Response("Bad Request", { status: 400 });
};

function parseMomentFields(
  formData: FormData,
):
  | { fields: MomentFields; errors?: never }
  | { fields?: never; errors: MomentErrors } {
  const name = formData.get("name");
  const year = formData.get("year");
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
  } else if (typeof year !== "string" || !/^\d{1,4}$/.test(year.trim())) {
    errors.year = "Year must be a whole number, like 2030";
  }
  if (typeof color !== "string" || !(color in PALETTE)) {
    errors.color = "Choose a color";
  }
  if (Object.keys(errors).length > 0) return { errors };
  const common = { name: (name as string).trim(), color: color as string };
  return {
    fields: isCalculated
      ? { ...common, calculation: { rule, sourceIds } }
      : { ...common, year: Number((year as string).trim()) },
  };
}
