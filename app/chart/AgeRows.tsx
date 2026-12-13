// One labelled, uncolored row per Person with their age under each labelled
// Year of the axis.
import { chartColumns, GUTTER_COLUMN } from "~/chart/columns";
import { labelledYears } from "~/chart/YearAxis";

export interface ChartPerson {
  id: string;
  name: string;
}

export function AgeRows({
  years,
  people,
  ages,
}: {
  years: number[];
  people: ChartPerson[];
  /** Each Person's age in every Year, aligned with `years`. */
  ages: { personId: string; ages: number[] }[];
}) {
  const labelled = labelledYears(years);
  return (
    <div aria-label="Ages" role="group" className="py-1">
      {people.map((person) => (
        <ol
          key={person.id}
          aria-label={`${person.name}'s age`}
          className="grid text-xs text-slate-600"
          style={chartColumns(years)}
        >
          {years.map((year, i) => (
            <li key={year} data-year={year} className="pl-1 whitespace-nowrap">
              {labelled.has(year)
                ? ages.find((a) => a.personId === person.id)?.ages[i]
                : null}
            </li>
          ))}
          <li style={GUTTER_COLUMN} className="truncate pl-1">
            {person.name}
          </li>
        </ol>
      ))}
    </div>
  );
}
