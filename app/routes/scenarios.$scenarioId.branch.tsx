// Branches a Scenario into a new one owned by the logged-in user. Anyone
// logged in who can view the Scenario can; a logged-out visitor is sent to
// log in, and a Scenario they can't view gets the same 404 as a missing one.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect } from "react-router";
import invariant from "tiny-invariant";

import {
  branchScenario,
  orNotFound,
  scenarioAccess,
} from "~/models/scenario.server";
import { requireUserId } from "~/session.server";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const viewer = await requireUserId(request);
  orNotFound(await scenarioAccess(viewer, params.scenarioId));
  const name = (await request.formData()).get("name");
  if (typeof name !== "string" || name.trim() === "") {
    return data({ errors: { name: "Name is required" } }, { status: 400 });
  }
  const { value: branch } = orNotFound(
    await branchScenario(viewer, params.scenarioId, name.trim()),
  );
  return redirect(`/scenarios/${branch.id}`);
};

// Nothing to show here: a visit goes back to the Scenario.
export const loader = ({ params }: LoaderFunctionArgs) =>
  redirect(`/scenarios/${params.scenarioId}`);
