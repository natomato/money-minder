import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useActionData, useLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { StreamEditor } from "~/components/stream-editor";
import {
  deleteStream,
  loadStream,
  orNotFound,
  Refusal,
  requireOwner,
  updateStream,
} from "~/models/scenario.server";
import type { Side } from "~/scenario/projection";
import { parseStreamForm } from "~/scenario/stream-form";
import { getUserId } from "~/session.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.streamId, "streamId not found");
  invariant(params.scenarioId, "scenarioId not found");
  const { value: stream, canEdit } = orNotFound(
    await loadStream(
      await getUserId(request),
      params.scenarioId,
      params.streamId,
    ),
  );
  return data({ stream, canEdit });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.streamId, "streamId not found");
  invariant(params.scenarioId, "scenarioId not found");
  const { scenarioId, streamId } = params;
  const viewer = await getUserId(request);
  await requireOwner(viewer, scenarioId);
  const formData = await request.formData();

  if (formData.get("intent") === "delete") {
    const { value } = orNotFound(
      await deleteStream(viewer, scenarioId, streamId),
    );
    // The Chart tells the owner which Moments went with the Stream.
    const deleted = new URLSearchParams(
      value instanceof Refusal
        ? []
        : value.deletedMoments.map((name) => ["deletedMoment", name]),
    );
    return redirect(
      `/scenarios/${scenarioId}${deleted.size > 0 ? `?${deleted}` : ""}`,
    );
  }

  const { fields, errors } = parseStreamForm(formData);
  if (!fields) {
    return data(
      { errors, saved: false, deletedMoments: [] as string[] },
      { status: 400 },
    );
  }
  const { value } = orNotFound(
    await updateStream(viewer, scenarioId, streamId, fields),
  );
  if (value instanceof Refusal) {
    return data(
      {
        errors: { form: value.message },
        saved: false,
        deletedMoments: [] as string[],
      },
      { status: 400 },
    );
  }
  return data({
    errors: undefined,
    saved: true,
    deletedMoments: value.deletedMoments,
  });
};

export default function StreamPage() {
  const { stream, canEdit } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  if (!canEdit) return <StreamDetails stream={stream} />;

  return (
    <StreamEditor
      // A key per stored version starts the editor afresh after each save,
      // showing what was stored (e.g. a monthly amount as 12× per Year).
      key={`${stream.id}|${String(stream.updatedAt)}`}
      stream={stream}
      errors={actionData?.errors}
      saved={actionData?.saved}
      deletedMoments={actionData?.deletedMoments}
    />
  );
}

type LoadedStream = ReturnType<typeof useLoaderData<typeof loader>>["stream"];

/** A Stream for someone who can view its Scenario but not edit it. */
function StreamDetails({ stream }: { stream: LoadedStream }) {
  const isIncome = stream.direction === "income";
  return (
    <section id="stream-details" key={stream.id}>
      <h3 className="text-2xl font-bold">{stream.name}</h3>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        <dt>Income or Expense:</dt>
        <dd>{isIncome ? "Income" : "Expense"}</dd>
        <dt>Per month:</dt>
        <dd className={isIncome ? "" : "text-red-500"}>
          {moneyFormat(Math.round(stream.amountPerYear / 12))}
        </dd>
        <dt>Per Year:</dt>
        <dd className={isIncome ? "" : "text-red-500"}>
          {moneyFormat(stream.amountPerYear)}
        </dd>
        <dt>Start:</dt>
        <dd>{describeStartOrStop("start", stream)}</dd>
        <dt>Stop:</dt>
        <dd>{describeStartOrStop("stop", stream)}</dd>
      </dl>
    </section>
  );
}

/** How a Stream's start or stop is set, in glossary terms. */
function describeStartOrStop(which: Side, stream: LoadedStream): string {
  const kind = which === "start" ? stream.startKind : stream.stopKind;
  const moment = which === "start" ? stream.startMoment : stream.stopMoment;
  const inclusive =
    which === "start" ? stream.startInclusive : stream.stopInclusive;
  const length = which === "start" ? stream.startLength : stream.stopLength;
  if (kind === "moment" && moment) {
    const [at, after] =
      which === "start" ? ["at", "after"] : ["through", "until"];
    return `${inclusive ? at : after} Moment "${moment.name}" (${moment.year ?? "calculated"})`;
  }
  if (kind === "length" && length !== null) {
    return `Length: ${length} ${length === 1 ? "Year" : "Years"}`;
  }
  return "not set";
}

function moneyFormat(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}
