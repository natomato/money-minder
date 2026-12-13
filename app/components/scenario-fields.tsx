// Form fields shared by the New Scenario form and the Household editor.
import type { ScenarioDetails } from "~/scenario/household-form";

export const INPUT_CLASSES =
  "rounded-md border-2 border-blue-500 px-3 py-1 text-lg leading-6";

export const BUTTON_CLASSES =
  "rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 focus:bg-blue-400";

interface FieldProps {
  label: string;
  name: string;
  defaultValue?: string | number;
  error?: string;
  numeric?: boolean;
  className?: string;
}

/** A labelled text input with its error message underneath. */
export function Field({
  label,
  name,
  defaultValue,
  error,
  numeric = false,
  className = "w-40",
}: FieldProps) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1">
        <span>{label}</span>
        <input
          name={name}
          defaultValue={defaultValue}
          inputMode={numeric ? "numeric" : undefined}
          className={`${INPUT_CLASSES} ${className}`}
          aria-invalid={error ? true : undefined}
          aria-errormessage={error ? errorId : undefined}
        />
      </label>
      {error ? (
        <div className="text-red-700" id={errorId}>
          {error}
        </div>
      ) : null}
    </div>
  );
}

/** A Scenario's name and Starting Balance. */
export function ScenarioDetailsFields({
  defaults,
  errors,
}: {
  defaults?: ScenarioDetails;
  errors?: Partial<Record<keyof ScenarioDetails, string>>;
}) {
  return (
    <div className="flex flex-wrap gap-4">
      <Field
        label="Scenario name"
        name="name"
        defaultValue={defaults?.name}
        error={errors?.name}
        className="w-80"
      />
      <Field
        label="Starting Balance"
        name="startingBalance"
        defaultValue={defaults?.startingBalance}
        error={errors?.startingBalance}
        numeric
      />
    </div>
  );
}

/**
 * A Person's name and birth year inputs, plus, for a Person being added, the
 * Year of their Death Moment. They carry their own accessible labels (e.g.
 * "Person 1 name"), since several Persons share one form.
 */
export function PersonFields({
  nameLabel,
  birthYearLabel,
  deathYearLabel,
  defaults,
  errors,
}: {
  nameLabel: string;
  birthYearLabel: string;
  /** Given only for a Person being added; their Death Moment moves later. */
  deathYearLabel?: string;
  defaults?: { name: string; birthYear: number };
  errors?: { name?: string; birthYear?: string; deathYear?: string };
}) {
  const messages = [errors?.name, errors?.birthYear, errors?.deathYear].filter(
    Boolean,
  );
  return (
    <>
      <input
        name="personName"
        aria-label={nameLabel}
        placeholder="Name"
        defaultValue={defaults?.name}
        className={`${INPUT_CLASSES} w-48`}
        aria-invalid={errors?.name ? true : undefined}
      />
      <input
        name="personBirthYear"
        aria-label={birthYearLabel}
        placeholder="Birth year"
        inputMode="numeric"
        defaultValue={defaults?.birthYear}
        className={`${INPUT_CLASSES} w-32`}
        aria-invalid={errors?.birthYear ? true : undefined}
      />
      {deathYearLabel ? (
        <input
          name="personDeathYear"
          aria-label={deathYearLabel}
          placeholder="Dies in"
          inputMode="numeric"
          className={`${INPUT_CLASSES} w-32`}
          aria-invalid={errors?.deathYear ? true : undefined}
        />
      ) : null}
      {messages.length > 0 ? (
        <span className="text-red-700">{messages.join(". ")}</span>
      ) : null}
    </>
  );
}
