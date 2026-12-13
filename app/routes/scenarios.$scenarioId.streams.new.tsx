// Adding a Stream to a Scenario: only its owner can.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useActionData } from "react-router";
import invariant from "tiny-invariant";

import { StreamEditor } from "~/components/stream-editor";
import {
  addStream,
  loadScenario,
  orNotFound,
  requireOwner,
} from "~/models/scenario.server";
import { parseStreamForm } from "~/scenario/stream-form";
import { getUserId } from "~/session.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { canEdit } = orNotFound(
    await loadScenario(params.scenarioId, await getUserId(request)),
  );
  if (!canEdit) throw new Response("Not Found", { status: 404 });
  return null;
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenarioId } = params;
  const viewer = await getUserId(request);
  await requireOwner(viewer, scenarioId);
  const { fields, errors } = parseStreamForm(await request.formData());
  if (!fields) return data({ errors }, { status: 400 });
  orNotFound(await addStream(viewer, scenarioId, fields));
  return redirect(`/scenarios/${scenarioId}`);
};

export default function NewStream() {
  const actionData = useActionData<typeof action>();
  return <StreamEditor errors={actionData?.errors} />;
}
