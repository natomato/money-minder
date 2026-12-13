import { useFetcher } from "react-router";

import { BUTTON_CLASSES, Field } from "~/components/scenario-fields";
import type { action } from "~/routes/scenarios.$scenarioId.branch";

/**
 * Branches the Scenario into a new one, under a new name, owned by the user
 * and private. Offered to any logged-in user who can view the Scenario.
 */
export function BranchForm({ scenarioId }: { scenarioId: string }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <fetcher.Form
      method="post"
      action={`/scenarios/${scenarioId}/branch`}
      aria-label="Branch this Scenario"
      className="flex flex-wrap items-end gap-2"
    >
      <Field
        label="Branch name"
        name="name"
        error={fetcher.data?.errors.name}
        className="w-64"
      />
      <div>
        <button type="submit" className={BUTTON_CLASSES}>
          Branch
        </button>
      </div>
    </fetcher.Form>
  );
}
