// Adding a Stream to a Scenario: only its owner can.
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useActionData } from "react-router";
import invariant from "tiny-invariant";

import { StreamEditor } from "~/components/stream-editor";
import {
  addStream,
  orNotFound,
  Refusal,
  requireOwner,
} from "~/models/scenario.server";
import { parseStreamForm } from "~/scenario/stream-form";
import { getUserId } from "~/session.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  await requireOwner(await getUserId(request), params.scenarioId);
  return null;
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenarioId } = params;
  const viewer = await getUserId(request);
  await requireOwner(viewer, scenarioId);
  const { fields, errors } = parseStreamForm(await request.formData());
  if (!fields) return data({ errors }, { status: 400 });
  const { value } = orNotFound(await addStream(viewer, scenarioId, fields));
  if (value instanceof Refusal) {
    return data({ errors: { form: value.message } }, { status: 400 });
  }
  return redirect(`/scenarios/${scenarioId}`);
};

export default function NewStream() {
  const actionData = useActionData<typeof action>();
  return <StreamEditor errors={actionData?.errors} />;
}
