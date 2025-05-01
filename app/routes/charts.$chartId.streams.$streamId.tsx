import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  Form,
  Outlet,
  useActionData,
  useLoaderData,
  isRouteErrorResponse,
  useRouteError,
} from "@remix-run/react";
import React, { PropsWithChildren, useEffect, useRef } from "react";
import invariant from "tiny-invariant";

import { getChart, updateStream } from "~/models/chart.server";
import type { StreamWithData, StreamColor } from "~/utils/chart";
import { CHART_COLORS } from "~/utils/chart";
import { shorten } from "~/utils";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  invariant(params.streamId, "streamId not found");
  invariant(params.chartId, "chartId not found");
  const { chart } = await getChart(params.chartId);
  if (!chart) {
    throw new Response("Chart Not Found", { status: 404 });
  }
  const stream = chart.streamsWithData.find(
    (stream) => stream.id === params.streamId,
  );
  if (!stream) {
    throw new Response("Income or Expense Stream Not Found", { status: 404 });
  }
  return json({ stream });
};

//Action code is executed on the server and not sent to the client.
export const action = async ({ params, request }: ActionFunctionArgs) => {
  const formData = await request.formData();
  const id = formData.get("id");
  const name = formData.get("name");
  const streamBoundary = formData.get("streamBoundary");
  const amountInput = formData.get("amountPerYr");
  const isIncomeInput = formData.get("isIncome");
  const start = formData.get("start");
  const color = formData.get("color");
  const stop = formData.get("stop");

  const errors: Record<string, string> = {};


  // Validate required fields
  if (!id || typeof id !== "string") errors.id = "Invalid id";
  if (!name || typeof name !== "string") errors.name = "Name is required";
  if (!streamBoundary || typeof streamBoundary !== "string") errors.streamBoundary = "Stream boundary is required";

  // Validate optional fields
  if (start && typeof start === "string") {
    if (!/^\d{2}\/\d{2}\/\d{2}$/.test(start)) {
      errors.start = "Start date must be in MM/DD/YY format";
    }
  }

  if (stop && typeof stop === "string") {
    if (!/^\d{2}\/\d{2}\/\d{2}$/.test(stop)) {
      errors.stop = "Stop date must be in MM/DD/YY format";
    }
  }

  // Return errors if validation failed
  if (Object.keys(errors).length > 0) {
    return json({ errors }, { status: 400 });
  }

  // Prepare the update data with required fields
  const updateData = {
    id,
    name,
    streamBoundary,
    amountPerYr: 0, // Default value
    isIncome: false, // Default value
    color: color as StreamColor, // Default value, adjust as needed
    setDuration: null, // Optional field
    startDate: null, // Optional field
    stopDate: null, // Optional field
    startMomentId: "placeholder", // Required by type, but will be handled by prisma
    stopMomentId: "placeholder", // Required by type, but will be handled by prisma
  };

  // Handle optional number fields
  if (amountInput && typeof amountInput === "string" && amountInput.length > 0) {
    updateData.amountPerYr = Number(amountInput);
  }

  // Handle boolean fields
  if (isIncomeInput && typeof isIncomeInput === "string") {
    updateData.isIncome = Number(isIncomeInput) === 1;
  }

  try {
    const fullReturnedData = await updateStream({
      ...updateData,
      id: id as string,
      name: name as string,
      streamBoundary: streamBoundary as string
    });
    return json(
      { ...fullReturnedData },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return json(
      { errors: { form: "Failed to update stream. Please try again." } },
      { status: 500 }
    );
  }
};

type ActionData = {
  errors?: {
    name?: string;
    amount?: string;
    start?: string;
    stop?: string;
    form?: string;
  };
};

export default function StreamDetails() {
  const { stream } = useLoaderData<typeof loader>();
  const actionData = useActionData<ActionData>();
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (actionData?.errors?.name) {
      nameRef.current?.focus();
    } else if (actionData?.errors?.amount) {
      amountRef.current?.focus();
    } else if (actionData?.errors?.start) {
      startRef.current?.focus();
    } else if (actionData?.errors?.stop) {
      stopRef.current?.focus();
    }
  }, [actionData]);

  return (
    <section id="stream-details" className="">
      <h3 className="text-2xl font-bold">{stream.name}</h3>
      <Form
        method="post"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          width: "100%",
        }}
      >
        <input type="hidden" name="id" value={stream.id} />
        <input type="hidden" name="color" value={stream.color} />
        <input
          type="hidden"
          name="streamBoundary"
          value={stream.streamBoundary}
        />
        <div>
          <label className="flex w-full flex-col gap-1">
            <span>Name: </span>
            <input
              ref={nameRef}
              name="name"
              defaultValue={stream.name}
              className="w-80 flex-1 rounded-md border-2 border-blue-500 px-3 text-lg leading-loose"
              // className="w-40 flex-1 rounded-md border-2 border-blue-500 px-3 py-2 text-lg leading-6"
              aria-invalid={actionData?.errors?.name ? true : undefined}
              aria-errormessage={
                actionData?.errors?.name ? "name-error" : undefined
              }
            />
          </label>
          {actionData?.errors?.name ? (
            <div className="pt-1 text-red-700" id="name-error">
              {actionData.errors.name}
            </div>
          ) : null}
        </div>

        <div>
          <label className="flex w-full flex-col gap-1">
            <div className="mr-16">
              <select name="isIncome">
                <option value={1} selected={stream.isIncome}>Income: </option>
                <option value={0} selected={!stream.isIncome}>Expense: </option>
              </select>
            </div>
            <input
              ref={amountRef}
              name="amountPerYr"
              type="text"
              inputMode="numeric"
              pattern="-?\d*"
              title="Accepts only numbers. No '$' or '.' decimal point"
              className="w-40 flex-1 rounded-md border-2 border-blue-500 px-3 py-2 text-lg leading-6"
              aria-invalid={actionData?.errors?.amount ? true : undefined}
              aria-errormessage={
                actionData?.errors?.amount ? "amount-error" : undefined
              }
            />
          </label>
          {actionData?.errors?.amount ? (
            <div className="pt-1 text-red-700" id="amount-error">
              {actionData.errors.amount}
            </div>
          ) : null}
          <p>
            <span>Per month: </span>
            <span className={`mr-8 ${stream.isIncome ? "" : "text-red-500"}`}>
              {moneyFormat(Math.abs(Math.round(stream.amountPerYr / 12)))}
            </span>
            <span>Per year: </span>
            <span className={`mr-8 ${stream.isIncome ? "" : "text-red-500"}`}>
              {moneyFormat(Math.abs(stream.amountPerYr))}
            </span>
          </p>
        </div>
        <div>
          <label htmlFor="start-boundary" className="flex flex-col gap-1">
            <div className="mr-16">
              <span>Start: </span>
              <select id="start-boundary">
                <option value="start_date">based on date</option>
                <option value="start_event">based on event</option>
                <option value="start_duration">based on duration</option>
              </select>
            </div>
            <input
              ref={startRef}
              name="start"
              type="text"
              title="Accepts only MM/DD/YY"
              className="w-40 flex-1 rounded-md border-2 border-blue-500 px-3 py-2 text-lg leading-6"
              aria-invalid={actionData?.errors?.start ? true : undefined}
              aria-errormessage={
                actionData?.errors?.start ? "start-error" : undefined
              }
            />
          </label>
          {actionData?.errors?.start ? (
            <div className="pt-1 text-red-700" id="start-error">
              {actionData.errors.start}
            </div>
          ) : null}
        </div>
        <div>
          <label htmlFor="stop-boundary" className="flex flex-col gap-1">
            <div className="mr-16">
              <span>Stop: </span>
              <select id="stop-boundary">
                <option value="stop_date">based on date</option>
                <option value="stop_event">based on event</option>
                <option value="stop_duration">based on duration</option>
              </select>
            </div>
            <input
              ref={stopRef}
              name="stop"
              type="text"
              title="Accepts only MM/DD/YY"
              className="w-40 flex-1 rounded-md border-2 border-blue-500 px-3 py-2 text-lg leading-6"
              aria-invalid={actionData?.errors?.stop ? true : undefined}
              aria-errormessage={
                actionData?.errors?.stop ? "stop-error" : undefined
              }
            />
          </label>
          {actionData?.errors?.stop ? (
            <div className="pt-1 text-red-700" id="stop-error">
              {actionData.errors.stop}
            </div>
          ) : null}
        </div>

        <div className="text-right">
          <button
            type="submit"
            className="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 focus:bg-blue-400"
          >
            Save
          </button>
        </div>
      </Form>
    </section>
  );
}

function moneyFormat(amount: number): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const numberString = absAmount.toString();

  // Add commas for thousands separators
  const parts = [];
  for (let i = numberString.length; i > 0; i -= 3) {
    parts.unshift(numberString.slice(Math.max(0, i - 3), i));
  }
  const formattedNumber = parts.join(",");

  // Combine all parts
  return `${isNegative ? "-" : ""}$${formattedNumber}`;
}

function Stream({ stream }: { stream: StreamWithData }) {
  const columns = {
    gridTemplateColumns: `repeat(${stream.data.length}, minmax(0, 1fr))`,
  };
  const emptyCell =
    "grid place-items-center text-xs min-h-8 rounded border-solid border-2 border-slate-300";
  const filledCell = `${emptyCell} ${CHART_COLORS[stream.color]}`;
  return (
    <div className="grid" style={columns}>
      {stream.data.map((value, index) => {
        return (
          <div
            className={value ? filledCell : emptyCell}
            key={`${stream.name.substring(0, 4)}-${index}`}
          >
            {shorten(value)}
          </div>
        );
      })}
    </div>
  );
}
