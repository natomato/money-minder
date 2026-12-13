import type { LoaderFunctionArgs } from "react-router";
import {
  data,
  NavLink,
  Outlet,
  useLoaderData,
  isRouteErrorResponse,
  useRouteError,
} from "react-router";
import invariant from "tiny-invariant";

import { StreamsPanel } from "~/chart/StreamsPanel";
import { getScenario } from "~/models/scenario.server";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenario } = await getScenario(params.scenarioId);
  if (!scenario) {
    throw new Response("Not Found", { status: 404 });
  }
  return data({ scenario });
};

export default function ChartPage() {
  const { scenario } = useLoaderData<typeof loader>();

  const streams = scenario.streams.map((projection) => {
    const { record } = projection.stream;
    return {
      ...projection,
      stream: {
        id: record.id,
        name: record.name,
        color: record.color,
        direction: projection.stream.direction,
        start: { kind: record.startKind, momentId: record.startMomentId },
        stop: { kind: record.stopKind, momentId: record.stopMomentId },
      },
    };
  });

  return (
    <main className="m-4 flex flex-col gap-4">
      <h1 className="text-2xl">
        <NavLink to=".">{scenario.name}</NavLink>
      </h1>
      <StreamsPanel
        years={scenario.years}
        streams={streams}
        moments={scenario.moments}
        people={scenario.people}
        ages={scenario.ages}
      />
      <Outlet />
    </main>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();

  if (error instanceof Error) {
    return <div>An unexpected error occurred: {error.message}</div>;
  }

  if (!isRouteErrorResponse(error)) {
    return <h1>Unknown Error</h1>;
  }

  if (error.status === 404) {
    return <div>Scenario not found</div>;
  }

  return <div>An unexpected error occurred: {error.statusText}</div>;
}
