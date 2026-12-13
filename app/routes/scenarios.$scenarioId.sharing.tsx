// Turns sharing on or off for a Scenario. Only the owner can; anyone else
// gets the same 404 as a missing Scenario.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect } from "react-router";
import invariant from "tiny-invariant";

import { orNotFound, requireOwner, setSharing } from "~/models/scenario.server";
import { getUserId } from "~/session.server";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const viewer = await getUserId(request);
  await requireOwner(viewer, params.scenarioId);
  const formData = await request.formData();
  const shared = formData.get("shared");
  if (shared !== "on" && shared !== "off") {
    return data({ error: "Choose sharing on or off" }, { status: 400 });
  }
  orNotFound(await setSharing(viewer, params.scenarioId, shared === "on"));
  return redirect(`/scenarios/${params.scenarioId}`);
};

// Nothing to show here: a visit goes back to the Scenario.
export const loader = ({ params }: LoaderFunctionArgs) =>
  redirect(`/scenarios/${params.scenarioId}`);
