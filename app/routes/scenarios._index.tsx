import type { LoaderFunctionArgs } from "react-router";
import { data, Link, useLoaderData } from "react-router";

import { listScenariosOwnedBy } from "~/models/scenario.server";
import { requireUserId } from "~/session.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const userId = await requireUserId(request);
  const scenarios = await listScenariosOwnedBy(userId);
  return data({ scenarios });
};

export default function ScenarioList() {
  const { scenarios } = useLoaderData<typeof loader>();
  return (
    <section className="flex bg-white">
      <div className="flex-1 p-6">
        {scenarios.length === 0 ? (
          <p className="p-4">No Scenarios yet</p>
        ) : (
          <ol>
            {scenarios.map((scenario) => (
              <li key={scenario.id}>
                <Link
                  className="block border-b bg-white p-4 text-xl"
                  to={scenario.id}
                >
                  {scenario.name}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
