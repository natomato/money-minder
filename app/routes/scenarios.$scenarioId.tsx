import { useState } from "react";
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

import { BalancePanel } from "~/chart/BalancePanel";
import type { ChartStream, ChartStreamProjection } from "~/chart/StreamsPanel";
import { StreamsPanel } from "~/chart/StreamsPanel";
import { BranchForm } from "~/components/branch-form";
import { MomentsPanel } from "~/components/moments-panel";
import { Sharing } from "~/components/sharing";
import type {
  StreamDraft,
  StreamEditorContext,
} from "~/components/stream-editor";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import type { Anchor, Length, StreamInput } from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";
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
  // The Stream being edited, as the Stream editor currently shows it.
  const [draft, setDraft] = useState<StreamDraft | null>(null);

  // While the Stream editor is open, the Chart (Streams and Balance) shows
  // the Scenario with the Stream as the editor has it, unsaved.
  const { streams, yearly } = draft
    ? projectWithDraft(scenario, draft)
    : {
        streams: scenario.streams.map(({ stream, ...projection }) => ({
          ...projection,
          stream: chartStream(stream.record, stream),
        })),
        yearly: scenario.yearly,
      };
  const editorContext: StreamEditorContext = {
    moments: scenario.moments,
    years: scenario.years,
    previewStream: setDraft,
  };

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
      <BalancePanel yearly={yearly} />
      {canEdit ? (
        <p>
          <Link to="streams/new" className="text-blue-700 underline">
            Add Stream
          </Link>
        </p>
      ) : null}
      <Outlet context={editorContext} />
    </main>
  );
}

type LoadedScenario = ReturnType<
  typeof useLoaderData<typeof loader>
>["scenario"];

/** A Stream as the Chart draws it. */
function chartStream(
  { id, name, color }: { id: string; name: string; color: string },
  { direction, start, stop }: Omit<StreamInput, "id" | "amountPerYear">,
): ChartStream {
  return {
    id,
    name,
    color,
    direction,
    start: chartEnd(start),
    stop: chartEnd(stop),
  };
}

function chartEnd(end: Anchor | Length) {
  return {
    kind: end.kind,
    momentId: end.kind === "moment" ? end.momentId : null,
  };
}

/**
 * The Scenario projected with the Stream the editor shows in place of its
 * stored self (or added, for a new Stream).
 */
function projectWithDraft(scenario: LoadedScenario, draft: StreamDraft) {
  const id = draft.id ?? NEW_STREAM_ID;
  const previewed = {
    ...draft,
    id,
    chart: chartStream({ ...draft, id }, draft),
  };
  const stored = scenario.streams.map(({ stream }) => ({
    ...stream,
    chart: chartStream(stream.record, stream),
  }));
  const streams = stored.some((stream) => stream.id === id)
    ? stored.map((stream) => (stream.id === id ? previewed : stream))
    : [...stored, previewed];
  const projection = projectScenario({
    firstYear: scenario.firstYear,
    lastYear: scenario.lastYear,
    startingBalance: scenario.startingBalance,
    people: [],
    // Moments at their resolved Years: Calculated ones are already resolved.
    moments: scenario.moments.flatMap(({ id, year }) =>
      year === null ? [] : [{ id, year }],
    ),
    streams,
  });
  return {
    streams: projection.streams.map(
      ({ stream, ...rest }): ChartStreamProjection => ({
        ...rest,
        stream: stream.chart,
      }),
    ),
    yearly: projection.yearly,
  };
}

const NEW_STREAM_ID = "new";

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
