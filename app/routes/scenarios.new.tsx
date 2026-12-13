import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, Form, redirect, useActionData } from "react-router";

import {
  BUTTON_CLASSES,
  PersonFields,
  ScenarioDetailsFields,
} from "~/components/scenario-fields";
import { createScenario, Refusal } from "~/models/scenario.server";
import type {
  FieldErrors,
  NewPersonDetails,
  ScenarioDetails,
} from "~/scenario/household-form";
import {
  parseNewPerson,
  parseScenarioDetails,
} from "~/scenario/household-form";
import { requireUserId } from "~/session.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await requireUserId(request);
  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const ownerId = await requireUserId(request);
  const formData = await request.formData();

  const details = parseScenarioDetails({
    name: formData.get("name"),
    startingBalance: formData.get("startingBalance"),
  });
  const names = formData.getAll("personName");
  const birthYears = formData.getAll("personBirthYear");
  const deathYears = formData.getAll("personDeathYear");
  const parsedPeople = names.map((name, index) => {
    const birthYear = birthYears[index];
    const deathYear = deathYears[index];
    // A row left completely blank is not a Person.
    if (isBlank(name) && isBlank(birthYear) && isBlank(deathYear)) return null;
    return parseNewPerson({ name, birthYear, deathYear });
  });

  const personErrors = parsedPeople.map((person) =>
    person && !person.ok ? person.errors : undefined,
  );
  const people = parsedPeople.flatMap((person) =>
    person?.ok ? [person.value] : [],
  );
  // The timeline runs through the last Person's death, so there must be one.
  const household =
    people.length === 0 && !personErrors.some(Boolean)
      ? "A Scenario needs at least one Person"
      : undefined;
  if (!details.ok || personErrors.some(Boolean) || household) {
    return data(
      {
        errors: {
          details: details.ok ? undefined : details.errors,
          people: personErrors,
          household,
        },
      },
      { status: 400 },
    );
  }

  const scenario = await createScenario(ownerId, details.value, people);
  if (scenario instanceof Refusal) {
    return data(
      {
        errors: {
          details: undefined,
          people: personErrors,
          household: scenario.message,
        },
      },
      { status: 400 },
    );
  }
  return redirect(`/scenarios/${scenario.id}`);
};

function isBlank(value: FormDataEntryValue | undefined) {
  return typeof value !== "string" || value.trim() === "";
}

const DEFAULTS: ScenarioDetails = { name: "", startingBalance: 0 };

interface ActionErrors {
  details?: FieldErrors<ScenarioDetails>;
  people: (FieldErrors<NewPersonDetails> | undefined)[];
  /** What is wrong with the Household as a whole. */
  household?: string;
}

export default function NewScenario() {
  const actionData = useActionData<typeof action>();
  const errors: ActionErrors | undefined = actionData?.errors;
  // Each row of People gets a stable key so removing one keeps the others' input.
  const [rows, setRows] = useState([0]);
  const [nextRow, setNextRow] = useState(1);

  return (
    <main className="m-4 flex flex-col gap-4">
      <h2 className="text-2xl">New Scenario</h2>
      <Form method="post" className="flex flex-col gap-4">
        <ScenarioDetailsFields defaults={DEFAULTS} errors={errors?.details} />

        <fieldset className="flex flex-col gap-2">
          <legend className="text-xl">People</legend>
          <p className="text-sm text-slate-600">
            The timeline starts this Year and runs through the Year the last
            Person dies.
          </p>
          {rows.map((row, index) => {
            const n = index + 1;
            return (
              <div key={row} className="flex flex-wrap items-center gap-2">
                <PersonFields
                  nameLabel={`Person ${n} name`}
                  birthYearLabel={`Person ${n} birth year`}
                  deathYearLabel={`Person ${n} death Year`}
                  errors={errors?.people[index]}
                />
                <button
                  type="button"
                  className="text-red-700 underline"
                  onClick={() => setRows(rows.filter((r) => r !== row))}
                >
                  Remove Person {n}
                </button>
              </div>
            );
          })}
          {errors?.household ? (
            <div role="alert" className="text-red-700">
              {errors.household}
            </div>
          ) : null}
          <div>
            <button
              type="button"
              className="rounded border border-blue-500 px-4 py-1 text-blue-700"
              onClick={() => {
                setRows([...rows, nextRow]);
                setNextRow(nextRow + 1);
              }}
            >
              Add Person
            </button>
          </div>
        </fieldset>

        <div>
          <button type="submit" className={BUTTON_CLASSES}>
            Create Scenario
          </button>
        </div>
      </Form>
    </main>
  );
}
