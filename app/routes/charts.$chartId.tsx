import type { LoaderFunctionArgs } from "@remix-run/node";
import type { Chart, Stream, Moment } from "@prisma/client";

import { Form, Link, NavLink, Outlet, useLoaderData } from "@remix-run/react";
import { json } from "@remix-run/node";
import { isRouteErrorResponse, useRouteError, } from "@remix-run/react";
import invariant from "tiny-invariant";

import { getChart, getFirstAndLastYear, getYearsBetween } from "~/models/chart.server";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  console.log('params:', params)
  invariant(params.chartId, "chartId not found");

  const chart = await getChart(params.chartId);
  if (!chart) {
    throw new Response("Not Found", { status: 404 });
  }

  let unitOfTime = "year"; //TODO: where is this value to be kept

  //calculate x-axis
  let xAxis: number[] = [];
  if (unitOfTime === 'year') {
    xAxis = getYearsBetween(chart.startDate, chart.stopDate);
  } else {
    throw new Response("Currently only year units are supported.", { status: 500 });
  }

  const colorsForTimelines = [
    "bg-sky-500",
    "bg-red-500",
    "bg-purple-500",
    "bg-orange-500",
    "bg-green-500",
    "bg-yellow-500",
  ]

  //convert an income stream to a timeline
  const timelines = chart.streams.map((stream, index): Timeline => {
    console.log('timelines', stream)
    console.log('about to call getFirstAndLastYear', getFirstAndLastYear)
    const { firstYear, lastYear, error } = getFirstAndLastYear(stream, chart.moments);
    // const firstYear = 2030, lastYear = 2040, error = null;
    if (error) {
      throw new Response(error, { status: 500 });
    }

    // map the stream to points on the x-axis
    const firstPoint = xAxis.indexOf(firstYear);
    const lastPoint = xAxis.indexOf(lastYear);

    if (firstPoint == -1 || lastPoint == -1) {
      throw Error(`Unable to find the start, ${firstYear}, or end, ${lastYear}, date for the ${stream.name} stream along the x-axis: [${xAxis[0]}...${xAxis[xAxis.length - 1]}]`)
    }

    let choice = index % colorsForTimelines.length; //repeat after last color used

    return {
      position: index,
      label: stream.name,
      xAxisBegin: firstPoint,
      xAxisEnd: lastPoint,
      total: xAxis.length,
      color: colorsForTimelines[choice],
      isIncome: stream.amountPerYr > 0,
    }
  });



  return json({ chart, timelines, xAxis });
};

type TimelineCell = {
  color?: string,
  label?: string,
  first?: boolean,
  last?: boolean,
}

function TimeLineCell({ color, label, first = false, last = false }: TimelineCell) {
  color = color || "";
  label = label || "";
  let classNames = "h-8";
  if (color) { classNames = classNames + ` ${color}` }
  if (label) { classNames = classNames + ` grid place-items-center` }
  if (first) { classNames = classNames + ` rounded-l-lg` }
  if (last) { classNames = classNames + ` rounded-r-lg` }

  return (
    <div className={classNames}>{label}</div>
  );
}

type Timeline = {
  position: number,
  label: string,
  xAxisBegin: number,
  xAxisEnd: number,
  total: number,
  color: string,
  isIncome: boolean,
}

//Create an array of default props for a TimelineCell of the given size
function newTimeline(size: number): TimelineCell[] {
  return Array.from({ length: size }, () => {
    return {
      label: '',
      color: '',
      first: false,
      last: false,
    }
  });
}

//Modify the array of default Timeline props to indicate if a cell is part of the incomeExpenseStream or empty space
function addBar(timeline: TimelineCell, index: number, first: number, last: number, color: string) {
  return {
    ...timeline,
    color: index >= first && index <= last ? color : '',
    first: index == first,
    last: index == last,
  }
}

//Modify the array of default Timeline props to add a label
function addLabel(timeline: TimelineCell, index: number, label: string) {
  return {
    ...timeline,
    label: index == 0 ? label : '',
  }
}


function Timeline({ label, position, xAxisBegin: first, xAxisEnd: last, total, color }: Timeline) {
  const columns = { gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }

  let timelineProps = newTimeline(total)
    .map((timeline, index) => addBar(timeline, index, first, last, color))
    .map((timeline, index) => addLabel(timeline, index, String(position + 1)))

  return (
    <div className="grid" style={columns} onClick={() => console.log(`clicked ${label}`)}>
      {timelineProps.map((props, index) => <TimeLineCell {...props} key={`${label.substr(0, 4)}-${index}`} />)}
    </div>
  )
}

type xAxisProps = {
  units: Array<number | string>
}

function XAxis({ units }: xAxisProps) {
  const columns = { gridTemplateColumns: `repeat(${units.length}, minmax(0, 1fr))` }
  return (
    <div className="grid" style={columns}>
      {units.map((unit) => {
        return <div className="text-sm border-l-2 border-black" key={unit}>{unit}</div>
      })}
    </div>
  )
}

function TimelineEditor({ label }: Timeline) {
  return (
    <div><p>{label}</p></div>
  )
}



let i = 1;

export default function ScenarioDetailsPage() {
  console.log('ScenarioDetailsPage', i++)
  const { chart, xAxis, timelines } = useLoaderData<typeof loader>();

  const incomeStreams = timelines.filter(line => line.isIncome);
  const expenseStreams = timelines.filter(line => !line.isIncome);

  return (
    <div className="flex h-full min-h-screen flex-col">
      <header className="flex items-center justify-between bg-slate-800 p-4 text-white">
        <h1 className="text-3xl font-bold">
          <Link to=".">Home</Link>
        </h1>
        <p className="text-3xl font-bold">Financial Plan Summary</p>
        <Form action="/logout" method="post">
          <button
            type="submit"
            className="rounded bg-slate-600 px-4 py-2 text-blue-100 hover:bg-blue-500 active:bg-blue-600"
          >
            Logout
          </button>
        </Form>
      </header>

      {/* <Outlet /> */}
      <main className="flex h-full bg-white">
        <div className="flex-1 p-6">
          <div className="flex h-full min-h-screen flex-col">
            <div className="flex flex-col border-solid border-red-200 font-sans text-2xl w-full h-80">
              {incomeStreams.map((timeline) => (
                <Timeline {...timeline} key={timeline.label} />
              ))
              }
              <XAxis units={xAxis} />
              {expenseStreams.map((timeline) => (
                <Timeline {...timeline} key={timeline.label} />
              ))
              }
              <section id='timeline-editor' className="m-4">
                <p>TO DO: Add Editor</p>
                <TimelineEditor {...expenseStreams[0]} />
              </section>
            </div>
          </div >
        </div>
      </main>
    </div>
  );
}

//TODO: test if this works
let j = 1;
export function ErrorBoundary() {
  console.log('render ErrorBoundary', j)
  const error = useRouteError();

  if (error instanceof Error) {
    return <div>An unexpected error occurred: {error.message}</div>;
  }

  if (!isRouteErrorResponse(error)) {
    return <h1>Unknown Error</h1>;
  }

  if (error.status === 404) {
    return <div>Note not found</div>;
  }

  return <div>An unexpected error occurred: {error.statusText}</div>;
}
