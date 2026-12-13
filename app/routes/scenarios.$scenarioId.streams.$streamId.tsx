import { useEffect, useRef } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, Form, useActionData, useLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { loadStream, orNotFound, updateStream } from "~/models/scenario.server";
import type { StreamInput } from "~/scenario/projection";
import { getUserId } from "~/session.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.streamId, "streamId not found");
  invariant(params.scenarioId, "scenarioId not found");
  const { value: stream, canEdit } = orNotFound(
    await loadStream(
      params.scenarioId,
      params.streamId,
      await getUserId(request),
    ),
  );
  return data({ stream, canEdit });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.streamId, "streamId not found");
  invariant(params.scenarioId, "scenarioId not found");
  const viewer = await getUserId(request);
  const formData = await request.formData();
  const name = formData.get("name");
  const direction = formData.get("direction");
  const amount = formData.get("amountPerYear");

  const errors: ActionErrors = {};
  if (typeof name !== "string" || name.trim() === "") {
    errors.name = "Name is required";
  }
  if (direction !== "income" && direction !== "expense") {
    errors.direction = "Choose Income or Expense";
  }
  if (typeof amount !== "string" || !/^\d+$/.test(amount)) {
    errors.amount = "Amount must be a whole number of dollars, 0 or more";
  }
  if (Object.keys(errors).length > 0) {
    return data({ errors }, { status: 400 });
  }

  let result;
  try {
    result = await updateStream(viewer, {
      id: params.streamId,
      scenarioId: params.scenarioId,
      name: (name as string).trim(),
      direction: direction as StreamInput["direction"],
      amountPerYear: Number(amount),
    });
  } catch (error) {
    console.error(error);
    return data(
      { errors: { form: "Failed to update Stream. Please try again." } },
      { status: 500 },
    );
  }
  orNotFound(result);
  return data({ errors: undefined }, { status: 200 });
};

interface ActionErrors {
  name?: string;
  direction?: string;
  amount?: string;
  form?: string;
}

export default function StreamEditor() {
  const { stream, canEdit } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const errors: ActionErrors | undefined = actionData?.errors;
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (errors?.name) {
      nameRef.current?.focus();
    } else if (errors?.amount) {
      amountRef.current?.focus();
    }
  }, [errors]);

  const isIncome = stream.direction === "income";

  if (!canEdit) return <StreamDetails stream={stream} />;

  return (
    <section id="stream-editor" key={stream.id}>
      <h3 className="text-2xl font-bold">{stream.name}</h3>
      <Form method="post">
        <fieldset className="flex w-full flex-col gap-2">
          <div>
            <label className="flex w-full flex-col gap-1">
              <span>Name: </span>
              <input
                ref={nameRef}
                name="name"
                defaultValue={stream.name}
                className="w-80 flex-1 rounded-md border-2 border-blue-500 px-3 text-lg leading-loose"
                aria-invalid={errors?.name ? true : undefined}
                aria-errormessage={errors?.name ? "name-error" : undefined}
              />
            </label>
            {errors?.name ? (
              <div className="pt-1 text-red-700" id="name-error">
                {errors.name}
              </div>
            ) : null}
          </div>

          <div>
            <label className="flex w-full flex-col gap-1">
              <span>Income or Expense: </span>
              <select
                name="direction"
                defaultValue={stream.direction}
                className="w-40"
              >
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </label>
            {errors?.direction ? (
              <div className="pt-1 text-red-700">{errors.direction}</div>
            ) : null}
            <label className="flex w-full flex-col gap-1">
              <span>Amount per Year: </span>
              <input
                ref={amountRef}
                name="amountPerYear"
                defaultValue={stream.amountPerYear}
                type="text"
                inputMode="numeric"
                pattern="\d+"
                title="Accepts only whole numbers. No '$', '-' or '.'"
                className="w-40 flex-1 rounded-md border-2 border-blue-500 px-3 py-2 text-lg leading-6"
                aria-invalid={errors?.amount ? true : undefined}
                aria-errormessage={errors?.amount ? "amount-error" : undefined}
              />
            </label>
            {errors?.amount ? (
              <div className="pt-1 text-red-700" id="amount-error">
                {errors.amount}
              </div>
            ) : null}
            <p>
              <span>Per month: </span>
              <span className={`mr-8 ${isIncome ? "" : "text-red-500"}`}>
                {moneyFormat(Math.round(stream.amountPerYear / 12))}
              </span>
              <span>Per Year: </span>
              <span className={`mr-8 ${isIncome ? "" : "text-red-500"}`}>
                {moneyFormat(stream.amountPerYear)}
              </span>
            </p>
          </div>

          <p>Start: {describeStartOrStop("start", stream)}</p>
          <p>Stop: {describeStartOrStop("stop", stream)}</p>

          {errors?.form ? (
            <div className="pt-1 text-red-700">{errors.form}</div>
          ) : null}

          <div className="text-right">
            <button
              type="submit"
              className="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 focus:bg-blue-400"
            >
              Save
            </button>
          </div>
        </fieldset>
      </Form>
    </section>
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
function describeStartOrStop(
  which: "start" | "stop",
  stream: LoadedStream,
): string {
  const kind = which === "start" ? stream.startKind : stream.stopKind;
  const year = which === "start" ? stream.startYear : stream.stopYear;
  const moment = which === "start" ? stream.startMoment : stream.stopMoment;
  const length = which === "start" ? stream.startLength : stream.stopLength;
  if (kind === "year" && year !== null) return `Year ${year}`;
  if (kind === "moment" && moment) {
    return `Moment "${moment.name}" (${moment.year ?? "calculated"})`;
  }
  if (kind === "length" && length !== null) {
    return `Length: ${length} ${length === 1 ? "Year" : "Years"}`;
  }
  return "not set";
}

function moneyFormat(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}
