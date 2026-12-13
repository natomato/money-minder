import { useState, useSyncExternalStore } from "react";
import { Form } from "react-router";

/**
 * The owner's sharing controls for a Scenario: whether it is shared, a toggle,
 * and, while shared, its link to copy.
 */
export function Sharing({
  scenarioId,
  shared,
}: {
  scenarioId: string;
  shared: boolean;
}) {
  const path = `/scenarios/${scenarioId}`;

  return (
    <section
      id="sharing"
      aria-label="Sharing"
      className="mb-4 flex flex-wrap items-center gap-2"
    >
      <span>
        {shared ? "Shared: anyone with the link can view" : "Private"}
      </span>
      <Form method="post" action={`${path}/sharing`}>
        <input type="hidden" name="shared" value={shared ? "off" : "on"} />
        <button
          type="submit"
          className="rounded bg-slate-600 px-3 py-1 text-white hover:bg-blue-500"
        >
          {shared ? "Turn sharing off" : "Turn sharing on"}
        </button>
      </Form>
      {shared ? <CopyLink path={path} /> : null}
    </section>
  );
}

/** The Scenario's full link, ready to copy. */
function CopyLink({ path }: { path: string }) {
  // The origin is only known in the browser; the server renders the path.
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => "",
  );
  const link = `${origin}${path}`;
  const [copied, setCopied] = useState(false);

  return (
    <>
      <label className="flex items-center gap-1">
        <span>Link to share</span>
        <input
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
          className="w-96 rounded border border-slate-300 px-2"
        />
      </label>
      <button
        type="button"
        className="rounded bg-blue-500 px-3 py-1 text-white hover:bg-blue-600"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        }}
      >
        Copy link
      </button>
      {copied ? <span role="status">Copied</span> : null}
    </>
  );
}

// The origin never changes while the page is open.
const noSubscription = () => () => undefined;
