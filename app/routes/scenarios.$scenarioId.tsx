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
  useSearchParams,
} from "react-router";
import invariant from "tiny-invariant";

import { BalancePanel } from "~/chart/BalancePanel";
import type { ChartStream, ChartStreamProjection } from "~/chart/StreamsPanel";
import { StreamsPanel } from "~/chart/StreamsPanel";
import { BranchForm } from "~/components/branch-form";
import { deletedMomentsMessage } from "~/components/deleted-moments-message";
import { MomentsPanel } from "~/components/moments-panel";
import { Sharing } from "~/components/sharing";
import type {
  StreamDraft,
  StreamEditorContext,
} from "~/components/stream-editor";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import type { EndpointChoice, TimelineRole } from "~/scenario/edits";
import { momentForTypedYear, storedOrDefaultInclusive } from "~/scenario/edits";
import type { Anchor, Length, Side, StreamInput } from "~/scenario/projection";
import { projectScenario } from "~/scenario/projection";
import { getUserId } from "~/session.server";
import { useOptionalUser } from "~/utils";
import type { PaletteColor } from "~/utils/palette";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { value: scenario, canEdit } = orNotFound(
    await loadScenario(await getUserId(request), params.scenarioId),
  );
  return data({ scenario, canEdit });
};

export default function ChartPage() {
  const { scenario, canEdit } = useLoaderData<typeof loader>();
  const user = useOptionalUser();
  // The Stream being edited, as the Stream editor currently shows it.
  const [draft, setDraft] = useState<StreamDraft | null>(null);
  // The Moments deleted along with a Stream, named by the Stream route.
  const [searchParams] = useSearchParams();
  const deletedMoments = searchParams.getAll("deletedMoment");

  // While the Stream editor is open, the Chart (Streams and Balance) shows
  // the Scenario with the Stream as the editor has it, unsaved.
  const { streams, yearly, moments } = draft
    ? projectWithDraft(scenario, draft)
    : {
        streams: scenario.streams.map(({ stream, ...projection }) => ({
          ...projection,
          stream: chartStream(stream.record, stream),
        })),
        yearly: scenario.yearly,
        moments: scenario.moments,
      };
  const editorContext: StreamEditorContext = {
    moments: scenario.moments,
    streams: scenario.streams.map(({ stream: { id, start, stop } }) => ({
      id,
      start,
      stop,
    })),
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
      {deletedMoments.length > 0 ? (
        <p role="status" className="text-sm text-slate-700">
          Stream deleted. {deletedMomentsMessage(deletedMoments)}
        </p>
      ) : null}
      <MomentsPanel
        scenarioId={scenario.id}
        moments={scenario.moments}
        canEdit={canEdit}
      />
      <StreamsPanel
        years={scenario.years}
        streams={streams}
        moments={moments}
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
    start: chartEndpoint(start),
    stop: chartEndpoint(stop),
  };
}

function chartEndpoint(endpoint: Anchor | Length) {
  return {
    kind: endpoint.kind,
    momentId: endpoint.kind === "moment" ? endpoint.momentId : null,
  };
}

/**
 * The Scenario projected with the Stream the editor shows in place of its
 * stored self (or added, for a new Stream). A typed Year shows as the Moment
 * saving would create for it. The editor always says whether each Anchor is
 * Inclusive; failing that, an Anchor gets the default for a new link.
 */
function projectWithDraft(scenario: LoadedScenario, draft: StreamDraft) {
  const id = draft.id ?? NEW_STREAM_ID;
  const draftMoments: LoadedScenario["moments"] = [];
  const endpoint = (side: Side, choice: EndpointChoice): Anchor | Length => {
    if (choice.kind === "length") return choice;
    const momentId =
      choice.kind === "moment"
        ? choice.momentId
        : typedYearMoment(side, choice.year).id;
    const inclusive =
      choice.inclusive ??
      storedOrDefaultInclusive(
        { streams: scenario.streams.map(({ stream }) => stream) },
        draft.id,
        side,
        momentId,
      );
    return { kind: "moment", momentId, inclusive };
  };
  const typedYearMoment = (side: Side, year: number) => {
    const moment = momentForTypedYear(
      draft,
      side,
      year,
      `${NEW_STREAM_ID}-${side}`,
    );
    draftMoments.push({
      ...moment,
      color: draft.color as PaletteColor,
      timeline: null,
      deathOf: null,
    });
    return moment;
  };
  const endpoints = {
    start: endpoint("start", draft.start),
    stop: endpoint("stop", draft.stop),
  };
  const moments = [...scenario.moments, ...draftMoments];
  const previewed = {
    ...draft,
    ...endpoints,
    id,
    chart: chartStream({ ...draft, id }, { ...draft, ...endpoints }),
  };
  const stored = scenario.streams.map(({ stream }) => ({
    ...stream,
    chart: chartStream(stream.record, stream),
  }));
  const streams = stored.some((stream) => stream.id === id)
    ? stored.map((stream) => (stream.id === id ? previewed : stream))
    : [...stored, previewed];
  const projection = projectScenario({
    nowMomentId: timelineMomentId(moments, "now"),
    lastPersonDiesMomentId: timelineMomentId(moments, "lastPersonDies"),
    startingBalance: scenario.startingBalance,
    people: [],
    // Moments at their resolved Years: Calculated ones are already resolved.
    moments: moments.flatMap(({ id, year }) =>
      year === null ? [] : [{ id, year }],
    ),
    streams,
  });
  return {
    moments,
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

function timelineMomentId(
  moments: LoadedScenario["moments"],
  timeline: TimelineRole,
) {
  return moments.find((moment) => moment.timeline === timeline)?.id ?? "";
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
