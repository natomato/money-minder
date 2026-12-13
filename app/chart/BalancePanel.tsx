// The Balance panel: a bar per Year for the Balance (below zero when the
// money runs out), plus lines for total Income and total Expense. Uses the
// same columns as the Streams panel so the two line up Year by Year.
import { chartColumns, GUTTER_COLUMN } from "~/chart/columns";
import { labelledYears } from "~/chart/YearAxis";
import type { YearProjection } from "~/scenario/projection";
import { shorten } from "~/utils";

type ChartYear = Pick<
  YearProjection,
  "year" | "income" | "expense" | "balance"
>;

const ALL_YEARS = { gridColumn: "1 / -2", gridRow: 1 } as const;

export function BalancePanel({ yearly }: { yearly: ChartYear[] }) {
  const years = yearly.map((y) => y.year);
  const labelled = labelledYears(years);
  const top = Math.max(
    0,
    ...yearly.flatMap((y) => [y.balance, y.income, y.expense]),
  );
  const bottom = Math.min(0, ...yearly.map((y) => y.balance));
  const range = top - bottom || 1;
  /** Distance from the top of the plot, in percent. */
  const fromTop = (value: number) => ((top - value) / range) * 100;
  const zero = fromTop(0);

  const line = (value: (y: ChartYear) => number) =>
    yearly.map((y, i) => `${i + 0.5},${fromTop(value(y))}`).join(" ");

  return (
    <section id="balance" aria-labelledby="balance-heading">
      <div className="mb-2 flex items-baseline gap-6">
        <h2 id="balance-heading" className="text-2xl">
          Balance
        </h2>
        <ul aria-label="Legend" className="flex gap-4 text-sm">
          <li className="flex items-center gap-1">
            <span className="size-3 bg-slate-400" />
            Balance
          </li>
          <li className="flex items-center gap-1">
            <span className="h-0.5 w-4 bg-emerald-600" />
            Income
          </li>
          <li className="flex items-center gap-1">
            <span className="h-0.5 w-4 bg-rose-600" />
            Expense
          </li>
        </ul>
      </div>
      <div className="grid h-48" style={chartColumns(years)}>
        {yearly.map(({ year, balance }, i) => {
          const label = `Balance in ${year}: ${balance.toLocaleString("en-US")}`;
          return (
            <div
              key={year}
              data-year={year}
              className="relative"
              style={{ gridColumn: i + 1, gridRow: 1 }}
            >
              <div
                role="img"
                aria-label={label}
                title={label}
                className="absolute inset-x-0.5 bg-slate-400"
                style={{
                  top: `${Math.min(fromTop(balance), zero)}%`,
                  height: `${Math.abs(fromTop(balance) - zero)}%`,
                }}
              />
            </div>
          );
        })}
        <div className="pointer-events-none relative" style={ALL_YEARS}>
          <div
            data-testid="zero-line"
            className="absolute inset-x-0 border-t border-slate-700"
            style={{ top: `${zero}%` }}
          />
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full overflow-visible"
            viewBox={`0 0 ${yearly.length} 100`}
            preserveAspectRatio="none"
          >
            <polyline
              data-series="income"
              points={line((y) => y.income)}
              className="fill-none stroke-emerald-600"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              data-series="expense"
              points={line((y) => y.expense)}
              className="fill-none stroke-rose-600"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        <div
          className="relative text-xs"
          style={{ ...GUTTER_COLUMN, gridRow: 1 }}
        >
          <span
            className="absolute -translate-y-1/2 pl-1"
            style={{ top: `${zero}%` }}
          >
            0
          </span>
        </div>
      </div>
      <ol
        aria-label="Balance per Year"
        className="mt-1 grid text-[0.65rem] text-slate-600"
        style={chartColumns(years)}
      >
        {yearly.map(({ year, balance }) => (
          <li key={year} className="pl-1 whitespace-nowrap">
            {labelled.has(year) ? shorten(balance) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
