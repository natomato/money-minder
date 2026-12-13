import type { LoaderFunctionArgs } from "react-router";
import { data, useLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { BalancePanel } from "~/chart/BalancePanel";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import { getUserId } from "~/session.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { value: scenario, canEdit } = orNotFound(
    await loadScenario(params.scenarioId, await getUserId(request)),
  );
  return data({ scenario, canEdit });
};

export default function ScenarioBalance() {
  const { scenario } = useLoaderData<typeof loader>();
  return <BalancePanel yearly={scenario.yearly} />;
}
