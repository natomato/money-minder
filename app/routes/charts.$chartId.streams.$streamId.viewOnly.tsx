import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import invariant from "tiny-invariant";

import { getChart } from "~/models/chart.server";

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

export default function StreamDetails() {
  const { stream } = useLoaderData<typeof loader>();

  //determine type of begining: date, moment, or duration
  // if moment: moment.name & moment.date
  // if duration: `${years} before`
  // if date: stream.stopDate
  //determine type of ending: date, moment, or duration

  return (
    <section id="stream-details" className="">
      <h3 className="text-2xl font-bold">{stream.name}</h3>
      <div>
        <p>Amount: {stream.amountPerYr}</p>
      </div>
      <div>
        <p>Bounded by</p>
        <p>Begins: </p>
        <p>Ends: </p>
      </div>
      <div>
        <p>Duration: {stream.setDuration}</p>
      </div>
    </section>
  );
}
