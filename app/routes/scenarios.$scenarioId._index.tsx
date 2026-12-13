import type { LoaderFunctionArgs } from "react-router";
import { data, useLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { loadScenario, orNotFound } from "~/models/scenario.server";
import { getUserId } from "~/session.server";
import { shorten } from "~/utils";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { value: scenario, canEdit } = orNotFound(
    await loadScenario(params.scenarioId, await getUserId(request)),
  );
  return data({ scenario, canEdit });
};

export default function BalancePanel() {
  const { scenario } = useLoaderData<typeof loader>();

  return (
    <section id="balance" className="">
      <h2 className="text-2xl">Balance</h2>
      <YearlyValues values={scenario.yearly.map((y) => y.balance)} />
    </section>
  );
}

/** One cell per Year of the timeline. */
function YearlyValues({ values }: { values: number[] }) {
  const columns = {
    gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))`,
  };
  return (
    <div className="grid" style={columns}>
      {values.map((value, index) => {
        return (
          <div
            className="grid min-h-8 place-items-center rounded border border-solid border-slate-300 text-xs"
            key={`col-${index + 1}`}
          >
            {shorten(value)}
          </div>
        );
      })}
    </div>
  );
}
