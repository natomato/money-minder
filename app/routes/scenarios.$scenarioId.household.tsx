// Editing a Scenario's name, timeline and Household (Starting Balance and
// People). Shown under the Chart, which updates after every change.
import { useEffect, useRef } from "react";
import type { ActionFunctionArgs } from "react-router";
import { data, useFetcher, useRouteLoaderData } from "react-router";
import invariant from "tiny-invariant";

import {
  BUTTON_CLASSES,
  PersonFields,
  ScenarioDetailsFields,
} from "~/components/scenario-fields";
import {
  addPerson,
  changeScenarioDetails,
  orNotFound,
  removePerson,
  requireOwner,
  updatePerson,
} from "~/models/scenario.server";
import { parsePerson, parseScenarioDetails } from "~/scenario/household-form";
import { getUserId } from "~/session.server";

import type { loader as scenarioLoader } from "./scenarios.$scenarioId";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const scenarioId = params.scenarioId;
  const viewer = await getUserId(request);
  await requireOwner(viewer, scenarioId);
  const formData = await request.formData();
  const intent = formData.get("intent");
  const personId = String(formData.get("personId") ?? "");

  if (intent === "details") {
    const details = parseScenarioDetails({
      name: formData.get("name"),
      firstYear: formData.get("firstYear"),
      lastYear: formData.get("lastYear"),
      startingBalance: formData.get("startingBalance"),
    });
    if (!details.ok) return data({ errors: details.errors }, { status: 400 });
    orNotFound(await changeScenarioDetails(viewer, scenarioId, details.value));
    return data({ errors: undefined });
  }

  if (intent === "removePerson") {
    orNotFound(await removePerson(viewer, scenarioId, personId));
    return data({ errors: undefined });
  }

  if (intent === "addPerson" || intent === "updatePerson") {
    const person = parsePerson({
      name: formData.get("personName"),
      birthYear: formData.get("personBirthYear"),
    });
    if (!person.ok) return data({ errors: person.errors }, { status: 400 });
    orNotFound(
      intent === "addPerson"
        ? await addPerson(viewer, scenarioId, person.value)
        : await updatePerson(viewer, scenarioId, personId, person.value),
    );
    return data({ errors: undefined });
  }

  throw new Response("Bad Request", { status: 400 });
};

type Errors = Record<string, string | undefined> | undefined;

export default function HouseholdEditor() {
  const loaded = useRouteLoaderData<typeof scenarioLoader>(
    "routes/scenarios.$scenarioId",
  );
  invariant(loaded, "Scenario not loaded");
  const { scenario, canEdit } = loaded;

  if (!canEdit) return <HouseholdSummary scenario={scenario} />;

  return (
    <section id="household" className="mt-4 flex flex-col gap-6">
      <h2 className="text-2xl">Household</h2>
      <ScenarioDetailsForm
        // Remount after a save so the inputs show the saved values.
        key={`${scenario.name}|${scenario.firstYear}|${scenario.lastYear}|${scenario.startingBalance}`}
        details={scenario}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-xl">People</legend>
        {scenario.people.map((person) => (
          <PersonForm
            key={`${person.id}|${person.name}|${person.birthYear}`}
            person={person}
          />
        ))}
        <NewPersonForm />
      </fieldset>
    </section>
  );
}

/** The Household as a viewer who can't edit it sees it. */
function HouseholdSummary({
  scenario,
}: {
  scenario: {
    firstYear: number;
    lastYear: number;
    startingBalance: number;
    people: { id: string; name: string; birthYear: number }[];
  };
}) {
  return (
    <section id="household" className="mt-4 flex flex-col gap-2">
      <h2 className="text-2xl">Household</h2>
      <p>
        Timeline: {scenario.firstYear} to {scenario.lastYear}
      </p>
      <p>
        Starting Balance: ${scenario.startingBalance.toLocaleString("en-US")}
      </p>
      <h3 className="text-xl">People</h3>
      {scenario.people.length === 0 ? (
        <p>No People</p>
      ) : (
        <ul>
          {scenario.people.map((person) => (
            <li key={person.id}>
              {person.name}, born {person.birthYear}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ScenarioDetailsForm({
  details,
}: {
  details: Parameters<typeof ScenarioDetailsFields>[0]["defaults"];
}) {
  const fetcher = useFetcher<typeof action>();
  const errors: Errors = fetcher.data?.errors;
  return (
    <fetcher.Form method="post">
      <div className="flex flex-col gap-4">
        <ScenarioDetailsFields defaults={details} errors={errors} />
        <div>
          <button
            type="submit"
            name="intent"
            value="details"
            className={BUTTON_CLASSES}
          >
            Save Scenario
          </button>
        </div>
      </div>
    </fetcher.Form>
  );
}

function PersonForm({
  person,
}: {
  person: { id: string; name: string; birthYear: number };
}) {
  const fetcher = useFetcher<typeof action>();
  const errors: Errors = fetcher.data?.errors;
  return (
    <fetcher.Form method="post">
      <div className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="personId" value={person.id} />
        <PersonFields
          nameLabel={`Name of ${person.name}`}
          birthYearLabel={`Birth year of ${person.name}`}
          defaults={person}
          errors={errors}
        />
        <button
          type="submit"
          name="intent"
          value="updatePerson"
          aria-label={`Save ${person.name}`}
          className={BUTTON_CLASSES}
        >
          Save
        </button>
        <button
          type="submit"
          name="intent"
          value="removePerson"
          aria-label={`Remove ${person.name}`}
          className="text-red-700 underline"
        >
          Remove
        </button>
      </div>
    </fetcher.Form>
  );
}

function NewPersonForm() {
  const fetcher = useFetcher<typeof action>();
  const errors: Errors = fetcher.data?.errors;
  const formRef = useRef<HTMLFormElement>(null);
  const added = fetcher.state === "idle" && fetcher.data && !errors;

  useEffect(() => {
    if (added) formRef.current?.reset();
  }, [added]);

  return (
    <fetcher.Form
      method="post"
      ref={formRef}
      className="flex flex-wrap items-center gap-2"
    >
      <PersonFields
        nameLabel="New Person's name"
        birthYearLabel="New Person's birth year"
        errors={errors}
      />
      <button
        type="submit"
        name="intent"
        value="addPerson"
        className={BUTTON_CLASSES}
      >
        Add Person
      </button>
    </fetcher.Form>
  );
}
