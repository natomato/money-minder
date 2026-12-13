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

import type { ChartStreamProjection } from "~/chart/StreamsPanel";
import { StreamsPanel } from "~/chart/StreamsPanel";
import { BranchForm } from "~/components/branch-form";
import { MomentsPanel } from "~/components/moments-panel";
import { Sharing } from "~/components/sharing";
import type {
  StreamDraft,
  StreamEditorContext,
} from "~/components/stream-editor";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import type { Anchor, Length } from "~/scenario/projection";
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

  const stored: ChartStreamProjection[] = scenario.streams.map((projection) => {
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
  const streams = draft
    ? withPreview(stored, previewProjection(draft, scenario))
    : stored;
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

/** The Chart's Streams with the previewed one in place of (or after) its stored self. */
function withPreview(
  stored: ChartStreamProjection[],
  preview: ChartStreamProjection,
): ChartStreamProjection[] {
  const isEdited = stored.some((s) => s.stream.id === preview.stream.id);
  return isEdited
    ? stored.map((s) => (s.stream.id === preview.stream.id ? preview : s))
    : [...stored, preview];
}

/** Where a Stream the editor shows would sit on the Chart. */
function previewProjection(
  draft: StreamDraft,
  scenario: {
    years: number[];
    moments: { id: string; year: number | null }[];
  },
): ChartStreamProjection {
  const id = draft.id ?? NEW_STREAM_ID;
  const [projection] = projectScenario({
    firstYear: scenario.years[0],
    lastYear: scenario.years[scenario.years.length - 1],
    startingBalance: 0,
    people: [],
    // Moments at their resolved Years: Calculated ones are already resolved.
    moments: scenario.moments.flatMap(({ id, year }) =>
      year === null ? [] : [{ id, year }],
    ),
    streams: [
      {
        id,
        direction: draft.direction,
        amountPerYear: 0,
        start: draft.start,
        stop: draft.stop,
      },
    ],
  }).streams;
  return {
    ...projection,
    stream: {
      id,
      name: draft.name,
      color: draft.color,
      direction: draft.direction,
      start: storedEnd(draft.start),
      stop: storedEnd(draft.stop),
    },
  };
}

const NEW_STREAM_ID = "new";

function storedEnd(end: Anchor | Length) {
  return {
    kind: end.kind,
    momentId: end.kind === "moment" ? end.momentId : null,
  };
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
