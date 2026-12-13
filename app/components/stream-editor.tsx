// The Stream editor: name, color, Income or Expense, an amount entered per
// month or per Year, and a Start and a Stop that are each a typed Year (saved
// as a new Moment created for the Stream), an existing Moment or a Length.
// An Anchor (a typed Year or a Moment) is at or after for a Start, and
// through or until for a Stop. As values change, the Chart previews the
// Stream (see `StreamPreview`); nothing is stored until it's saved.
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Form, useOutletContext } from "react-router";

import type { EditableStream, EndpointChoice } from "~/scenario/edits";
import { defaultInclusive } from "~/scenario/edits";
import type { StreamInput } from "~/scenario/projection";
import type { StreamErrors } from "~/scenario/stream-form";
import { parseAmountPerYear, parseStartOrStop } from "~/scenario/stream-form";
import { PALETTE_COLORS } from "~/utils/palette";

/** A Stream as the editor currently shows it, for the Chart to preview. */
export interface StreamDraft {
  /** The Stream being edited, or undefined for a new one. */
  id: string | undefined;
  name: string;
  color: string;
  direction: StreamInput["direction"];
  amountPerYear: StreamInput["amountPerYear"];
  start: EndpointChoice;
  stop: EndpointChoice;
}

/**
 * What the Scenario page gives the editor (as its Outlet context): the
 * Scenario's Moments, Streams (for the default of a new Anchor) and Years,
 * and a way to preview a Stream on the Chart.
 */
export interface StreamEditorContext {
  moments: EditorMoment[];
  streams: Pick<EditableStream, "id" | "start" | "stop">[];
  years: number[];
  previewStream: (draft: StreamDraft | null) => void;
}

/** A stored Stream, as the editor starts from. */
export interface EditedStream {
  id: string;
  name: string;
  color: string;
  direction: string;
  amountPerYear: number;
  startKind: string;
  startMomentId: string | null;
  startInclusive: boolean;
  startLength: number | null;
  stopKind: string;
  stopMomentId: string | null;
  stopInclusive: boolean;
  stopLength: number | null;
}

/**
 * A Moment a Stream can be anchored to, with its resolved Year (null for a
 * Calculated Moment that can't be resolved).
 */
interface EditorMoment {
  id: string;
  name: string;
  year: number | null;
  /** Set for a Calculated Moment. */
  calculation: unknown;
}

/** What an Endpoint is set to: a typed Year, a Moment or a Length. */
type Kind = "year" | "moment" | "length";

export function StreamEditor({
  stream,
  errors,
  saved,
  deletedMoments = [],
}: {
  /** The Stream to edit, or undefined to add one. */
  stream?: EditedStream;
  errors?: StreamErrors & { form?: string };
  saved?: boolean;
  /** The Moments created for a Stream that saving left unused, so deleted. */
  deletedMoments?: string[];
}) {
  const { moments, streams, years, previewStream } =
    useOutletContext<StreamEditorContext>();
  const [startKind, setStartKind] = useState(kindOf(stream?.startKind));
  const [stopKind, setStopKind] = useState(kindOf(stream?.stopKind));
  const [amountPerYear, setAmountPerYear] = useState(stream?.amountPerYear);

  const sortedMoments = [...moments].sort(
    (a, b) =>
      (a.year ?? Infinity) - (b.year ?? Infinity) ||
      a.name.localeCompare(b.name),
  );

  /**
   * Whether an Anchor the editor shows is Inclusive until the owner changes
   * it: the stored choice while it stays linked to the stored Moment;
   * otherwise the edit module's default for a new link. A typed Year makes a
   * new Moment, so its Anchor is the first linked: Inclusive.
   */
  function inclusiveFor(
    side: "start" | "stop",
    kind: Kind,
    momentId: string | undefined,
  ): boolean {
    if (kind !== "moment" || momentId === undefined) return true;
    const stored =
      side === "start" ? stream?.startMomentId : stream?.stopMomentId;
    if (stream && stored === momentId) {
      return side === "start" ? stream.startInclusive : stream.stopInclusive;
    }
    return defaultInclusive({ streams }, stream?.id, side, momentId);
  }
  const initialMomentId = (side: "start" | "stop") =>
    (side === "start" ? stream?.startMomentId : stream?.stopMomentId) ??
    sortedMoments[0]?.id;
  const [startInclusive, setStartInclusive] = useState(() =>
    inclusiveFor("start", startKind, initialMomentId("start")),
  );
  const [stopInclusive, setStopInclusive] = useState(() =>
    inclusiveFor("stop", stopKind, initialMomentId("stop")),
  );

  // The Chart stops previewing once the editor closes.
  useEffect(() => () => previewStream(null), [previewStream]);

  function onChange(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const amount = parseAmountPerYear(formData);
    setAmountPerYear(amount);
    const start = parseStartOrStop(formData, "start");
    const stop = parseStartOrStop(formData, "stop");
    if (!start || !stop) return;
    const name = String(formData.get("name") ?? "").trim();
    previewStream({
      id: stream?.id,
      name: name || stream?.name || "New Stream",
      color: String(formData.get("color")),
      direction: formData.get("direction") === "expense" ? "expense" : "income",
      // An amount that is not (yet) a valid one counts as nothing.
      amountPerYear: Math.max(0, amount ?? 0),
      start,
      stop,
    });
  }

  return (
    <section id="stream-editor" aria-label="Stream editor">
      <h3 className="text-2xl font-bold">
        {stream ? stream.name : "New Stream"}
      </h3>
      <Form method="post" onChange={onChange} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="save" />
        <div className="flex flex-wrap items-center gap-4">
          <label className={LABEL}>
            Name
            <input
              name="name"
              defaultValue={stream?.name}
              aria-invalid={errors?.name ? true : undefined}
              className={`${INPUT} w-64`}
            />
          </label>
          <label className={LABEL}>
            Color
            <select
              name="color"
              defaultValue={stream?.color ?? "SKY_BLUE"}
              className={INPUT}
            >
              {PALETTE_COLORS.map((color) => (
                <option key={color} value={color}>
                  {color.toLowerCase().replace("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            Income or Expense
            <select
              name="direction"
              defaultValue={stream?.direction ?? "income"}
              className={INPUT}
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className={LABEL}>
            Amount
            <input
              name="amount"
              defaultValue={stream?.amountPerYear}
              inputMode="numeric"
              aria-invalid={errors?.amount ? true : undefined}
              className={`${INPUT} w-32`}
            />
          </label>
          <select
            name="amountPer"
            aria-label="Amount per"
            defaultValue="year"
            className={INPUT}
          >
            <option value="month">per month</option>
            <option value="year">per Year</option>
          </select>
          {amountPerYear !== undefined ? (
            <span className="text-sm text-slate-600">
              {money(amountPerYear)} per Year (
              {money(Math.round(amountPerYear / 12))} per month)
            </span>
          ) : null}
        </div>

        <StartOrStopInputs
          which="start"
          stream={stream}
          kind={startKind}
          onKindChange={setStartKind}
          inclusive={startInclusive}
          onInclusiveChange={setStartInclusive}
          inclusiveFor={inclusiveFor}
          lengthDisabled={stopKind === "length"}
          moments={sortedMoments}
          defaultYear={years[0]}
        />
        <StartOrStopInputs
          which="stop"
          stream={stream}
          kind={stopKind}
          onKindChange={setStopKind}
          inclusive={stopInclusive}
          onInclusiveChange={setStopInclusive}
          inclusiveFor={inclusiveFor}
          lengthDisabled={startKind === "length"}
          moments={sortedMoments}
          defaultYear={years[years.length - 1]}
        />

        {errors && Object.keys(errors).length > 0 ? (
          <p role="alert" className="text-sm text-red-700">
            {Object.values(errors).join(". ")}
          </p>
        ) : null}
        {saved && !errors ? (
          <p role="status" className="text-sm text-green-700">
            Saved
            {deletedMoments.length > 0
              ? `. ${deletedMomentsMessage(deletedMoments)}`
              : null}
          </p>
        ) : null}

        <div>
          <button type="submit" className={BUTTON}>
            Save
          </button>
        </div>
      </Form>
      {stream ? (
        <Form method="post" className="mt-2">
          <input type="hidden" name="intent" value="delete" />
          <button type="submit" className={BUTTON}>
            Delete Stream
          </button>
        </Form>
      ) : null}
    </section>
  );
}

/**
 * A Start or Stop: a choice of Year, Moment or Length, then the input for
 * that choice. The inputs for the other choices stay in the form, hidden, so
 * switching back keeps what was typed; only the chosen one counts. A Year or
 * a Moment also chooses at or after (Start), or through or until (Stop);
 * linking another Moment, or switching between Year and Moment, shows that
 * link's default again.
 */
function StartOrStopInputs({
  which,
  stream,
  kind,
  onKindChange,
  inclusive,
  onInclusiveChange,
  inclusiveFor,
  lengthDisabled,
  moments,
  defaultYear,
}: {
  which: "start" | "stop";
  stream?: EditedStream;
  kind: Kind;
  onKindChange: (kind: Kind) => void;
  inclusive: boolean;
  onInclusiveChange: (inclusive: boolean) => void;
  inclusiveFor: (
    side: "start" | "stop",
    kind: Kind,
    momentId: string | undefined,
  ) => boolean;
  lengthDisabled: boolean;
  moments: EditorMoment[];
  defaultYear: number;
}) {
  const legend = which === "start" ? "Start" : "Stop";
  const momentId =
    which === "start" ? stream?.startMomentId : stream?.stopMomentId;
  const [selectedMomentId, setSelectedMomentId] = useState(
    momentId ?? moments[0]?.id,
  );
  const [inclusiveLabel, exclusiveLabel] =
    which === "start" ? ["at", "after"] : ["through", "until"];
  const year = moments.find((m) => m.id === momentId)?.year;
  const length = which === "start" ? stream?.startLength : stream?.stopLength;
  const choices: { kind: Kind; label: string; disabled: boolean }[] = [
    { kind: "year", label: "Year", disabled: false },
    { kind: "moment", label: "Moment", disabled: moments.length === 0 },
    { kind: "length", label: "Length", disabled: lengthDisabled },
  ];
  return (
    <fieldset className="flex flex-wrap items-center gap-3">
      <legend className="float-left mr-2 w-12 font-semibold">{legend}</legend>
      {choices.map((choice) => (
        <label key={choice.kind} className={LABEL}>
          <input
            type="radio"
            name={`${which}Kind`}
            value={choice.kind}
            checked={kind === choice.kind}
            disabled={choice.disabled}
            onChange={() => {
              onKindChange(choice.kind);
              onInclusiveChange(
                inclusiveFor(which, choice.kind, selectedMomentId),
              );
            }}
          />
          {choice.label}
        </label>
      ))}
      <select
        name={`${which}Inclusive`}
        aria-label={`${legend} ${inclusiveLabel} or ${exclusiveLabel}`}
        value={inclusive ? "inclusive" : "exclusive"}
        onChange={(event) =>
          onInclusiveChange(event.currentTarget.value === "inclusive")
        }
        hidden={kind === "length"}
        className={INPUT}
      >
        <option value="inclusive">{inclusiveLabel}</option>
        <option value="exclusive">{exclusiveLabel}</option>
      </select>
      <input
        name={`${which}Year`}
        aria-label={`${legend} Year`}
        type="number"
        step={1}
        defaultValue={year ?? defaultYear}
        hidden={kind !== "year"}
        className={`${INPUT} w-24`}
      />
      <span hidden={kind !== "year"} className="text-sm text-slate-500">
        saved as a new Moment
      </span>
      <select
        name={`${which}Moment`}
        aria-label={`${legend} Moment`}
        value={selectedMomentId}
        onChange={(event) => {
          const id = event.currentTarget.value;
          setSelectedMomentId(id);
          onInclusiveChange(inclusiveFor(which, "moment", id));
        }}
        hidden={kind !== "moment"}
        className={INPUT}
      >
        {moments.map((moment) => (
          <option key={moment.id} value={moment.id}>
            {momentLabel(moment)}
          </option>
        ))}
      </select>
      <span hidden={kind !== "length"} className={LABEL}>
        Length:
        <input
          name={`${which}Length`}
          aria-label={`${legend} Length`}
          type="number"
          min={1}
          step={1}
          defaultValue={length ?? 1}
          className={`${INPUT} w-16`}
        />
        Years
      </span>
    </fieldset>
  );
}

/** A Moment's name and resolved Year, marking a Calculated Moment. */
function momentLabel({ name, year, calculation }: EditorMoment): string {
  const resolved = year === null ? "no Year" : String(year);
  return `${name} (${calculation ? `calculated: ${resolved}` : resolved})`;
}

function kindOf(kind: string | undefined): Kind {
  return kind === "moment" || kind === "length" ? kind : "year";
}

/** Tells the owner which Moments created for a Stream went with an edit. */
export function deletedMomentsMessage(names: string[]): string {
  const list = names.map((name) => `"${name}"`).join(", ");
  return `Deleted ${names.length === 1 ? "the Moment" : "the Moments"} ${list}, which nothing else used`;
}

function money(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}

const LABEL = "flex items-center gap-1 text-sm";
const INPUT = "rounded border border-slate-400 px-1";
const BUTTON =
  "rounded bg-slate-600 px-3 py-1 text-sm text-white hover:bg-blue-500";
