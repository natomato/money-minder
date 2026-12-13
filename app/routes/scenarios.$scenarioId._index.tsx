import type { LoaderFunctionArgs } from "react-router";
import { data, useLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { BalancePanel } from "~/chart/BalancePanel";
import { getScenario } from "~/models/scenario.server";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { scenario } = await getScenario(params.scenarioId);
  if (!scenario) {
    throw new Response("Not Found", { status: 404 });
  }
  return data({ scenario });
};

export default function ScenarioBalance() {
  const { scenario } = useLoaderData<typeof loader>();
  return <BalancePanel yearly={scenario.yearly} />;
}
