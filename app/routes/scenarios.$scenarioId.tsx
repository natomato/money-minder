import type { LoaderFunctionArgs } from "react-router";
import {
  data,
  Link,
  NavLink,
  Outlet,
  useLoaderData,
  isRouteErrorResponse,
  useRouteError,
} from "react-router";
import invariant from "tiny-invariant";

import { StreamsPanel } from "~/chart/StreamsPanel";
import { BranchForm } from "~/components/branch-form";
import { MomentsPanel } from "~/components/moments-panel";
import { Sharing } from "~/components/sharing";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import { getUserId } from "~/session.server";
import { useOptionalUser } from "~/utils";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { value: scenario, canEdit } = orNotFound(
    await loadScenario(params.scenarioId, await getUserId(request)),
  );
  return data({ scenario, canEdit });
};

export default function ChartPage() {
  const { scenario, canEdit } = useLoaderData<typeof loader>();
  const user = useOptionalUser();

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
      <div className="flex items-baseline gap-4">
        <h1 className="text-2xl">
          <NavLink to=".">{scenario.name}</NavLink>
        </h1>
        {canEdit ? (
          <Link to="household" className="text-blue-700 underline">
            Edit Household
          </Link>
        ) : null}
      </div>
      {canEdit ? (
        <Sharing scenarioId={scenario.id} shared={scenario.shared} />
      ) : null}
      {user ? <BranchForm scenarioId={scenario.id} /> : null}
      <MomentsPanel
        scenarioId={scenario.id}
        moments={scenario.moments}
        canEdit={canEdit}
      />
      <StreamsPanel
        years={scenario.years}
        streams={streams}
        moments={scenario.moments.map((moment) => ({
          ...moment,
          isCalculated: moment.calculation !== null,
        }))}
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
