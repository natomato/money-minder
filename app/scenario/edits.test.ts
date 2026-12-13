import type { EditableMoment, EditableScenario, EditableStream } from "./edits";
import {
  addMoment,
  deleteMoment,
  Refusal,
  updateMoment,
  usesOfMoment,
} from "./edits";

function scenario(overrides: Partial<EditableScenario> = {}): EditableScenario {
  return { firstYear: 2025, moments: [], streams: [], ...overrides };
}

function simple(id: string, year: number): EditableMoment {
  return { id, name: id, color: "blue", year, calculation: null };
}

function compared(
  id: string,
  rule: "earliest" | "latest",
  sourceIds: string[],
): EditableMoment {
  return {
    id,
    name: id,
    color: "red",
    year: null,
    calculation: { rule, sourceIds },
  };
}

function stream(overrides: Partial<EditableStream> = {}): EditableStream {
  return {
    id: "pension",
    name: "Pension",
    start: { kind: "year", year: 2030 },
    stop: { kind: "year", year: 2040 },
    ...overrides,
  };
}

const aliceDies = simple("alice-dies", 2048);
const bobDies = simple("bob-dies", 2050);

test("a Compared Moment can be added from Simple Moments", () => {
  const result = addMoment(scenario({ moments: [aliceDies, bobDies] }), {
    id: "first-dies",
    name: "First Person dies",
    color: "red",
    calculation: { rule: "earliest", sourceIds: ["alice-dies", "bob-dies"] },
  });

  expect(result).toEqual(
    scenario({
      moments: [
        aliceDies,
        bobDies,
        {
          id: "first-dies",
          name: "First Person dies",
          color: "red",
          year: null,
          calculation: {
            rule: "earliest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
        },
      ],
    }),
  );
});

const firstDies = compared("first-dies", "earliest", [
  "alice-dies",
  "bob-dies",
]);

test("a Calculated Moment needs at least one Moment to calculate from", () => {
  const result = addMoment(scenario({ moments: [aliceDies] }), {
    id: "first-dies",
    name: "First Person dies",
    color: "red",
    calculation: { rule: "earliest", sourceIds: [] },
  });

  expect(result).toEqual(
    new Refusal("Choose at least one Moment to calculate from"),
  );
});

test("a Moment can't be calculated from itself", () => {
  const result = updateMoment(
    scenario({ moments: [aliceDies, bobDies] }),
    "alice-dies",
    {
      name: "Alice dies",
      color: "blue",
      calculation: { rule: "latest", sourceIds: ["alice-dies", "bob-dies"] },
    },
  );

  expect(result).toEqual(
    new Refusal("A Moment can't be calculated from itself"),
  );
});

test("a Moment can't be calculated from a Calculated Moment", () => {
  const result = addMoment(
    scenario({ moments: [aliceDies, bobDies, firstDies] }),
    {
      id: "move-to-nursing-home",
      name: "Move to nursing home",
      color: "green",
      calculation: { rule: "latest", sourceIds: ["first-dies", "bob-dies"] },
    },
  );

  expect(result).toEqual(
    new Refusal(
      "A Moment can be calculated only from Moments with a fixed Year",
    ),
  );
});

test("a Moment can't be calculated from a Moment the Scenario doesn't have", () => {
  const result = addMoment(scenario({ moments: [aliceDies] }), {
    id: "first-dies",
    name: "First Person dies",
    color: "red",
    calculation: { rule: "earliest", sourceIds: ["alice-dies", "carol-dies"] },
  });

  expect(result).toEqual(
    new Refusal(
      "A Moment can be calculated only from Moments with a fixed Year",
    ),
  );
});

test("a source of a Calculated Moment keeps a fixed Year", () => {
  const retire = simple("retire", 2040);
  const result = updateMoment(
    scenario({ moments: [aliceDies, bobDies, retire, firstDies] }),
    "bob-dies",
    {
      name: "Bob dies",
      color: "blue",
      calculation: { rule: "latest", sourceIds: ["retire"] },
    },
  );

  expect(result).toEqual(
    new Refusal(
      "This Moment is a source of a Calculated Moment, so it keeps a fixed Year",
    ),
  );
});

test("a source of a Calculated Moment can move to another Year", () => {
  const result = updateMoment(
    scenario({ moments: [aliceDies, bobDies, firstDies] }),
    "bob-dies",
    { name: "Bob dies", color: "green", year: 2045 },
  );

  expect(result).toEqual(
    scenario({
      moments: [
        aliceDies,
        {
          id: "bob-dies",
          name: "Bob dies",
          color: "green",
          year: 2045,
          calculation: null,
        },
        firstDies,
      ],
    }),
  );
});

test("deleting a Moment turns the Stream ends anchored to it into Year Anchors at its Year", () => {
  const retire = simple("retire", 2040);
  const pension = stream({
    start: { kind: "moment", momentId: "retire" },
    stop: { kind: "moment", momentId: "bob-dies" },
  });
  const salary = stream({
    id: "salary",
    name: "Salary",
    start: { kind: "year", year: 2025 },
    stop: { kind: "moment", momentId: "retire" },
  });
  const nursingHome = stream({
    id: "nursing-home",
    name: "Nursing home",
    start: { kind: "length", years: 3 },
    stop: { kind: "moment", momentId: "bob-dies" },
  });

  const result = deleteMoment(
    scenario({
      moments: [retire, bobDies],
      streams: [pension, salary, nursingHome],
    }),
    "retire",
  );

  expect(result).toEqual(
    scenario({
      moments: [bobDies],
      streams: [
        {
          ...pension,
          start: { kind: "year", year: 2040 },
          stop: { kind: "moment", momentId: "bob-dies" },
        },
        {
          ...salary,
          start: { kind: "year", year: 2025 },
          stop: { kind: "year", year: 2040 },
        },
        nursingHome,
      ],
    }),
  );
});

test("deleting a Calculated Moment with no Year turns the Stream ends anchored to it into Year Anchors at the first Year", () => {
  const noYear = compared("no-year", "latest", ["carol-dies"]);
  const solo = stream({
    id: "solo",
    name: "Solo living",
    start: { kind: "moment", momentId: "no-year" },
    stop: { kind: "length", years: 5 },
  });

  const result = deleteMoment(
    scenario({ firstYear: 2025, moments: [noYear], streams: [solo] }),
    "no-year",
  );

  expect(result).toEqual(
    scenario({
      firstYear: 2025,
      moments: [],
      streams: [{ ...solo, start: { kind: "year", year: 2025 } }],
    }),
  );
});

test("deleting a source of a Calculated Moment removes it from the Calculated Moment's sources", () => {
  const result = deleteMoment(
    scenario({ moments: [aliceDies, bobDies, firstDies] }),
    "bob-dies",
  );

  expect(result).toEqual(
    scenario({
      moments: [aliceDies, compared("first-dies", "earliest", ["alice-dies"])],
    }),
  );
});

test("deleting the only source of a Calculated Moment leaves it a Moment with a fixed Year at the Year it had", () => {
  const lastDies = compared("last-dies", "latest", ["bob-dies"]);

  const result = deleteMoment(
    scenario({ moments: [bobDies, lastDies] }),
    "bob-dies",
  );

  expect(result).toEqual(
    scenario({
      moments: [
        {
          id: "last-dies",
          name: "last-dies",
          color: "red",
          year: 2050,
          calculation: null,
        },
      ],
    }),
  );
});

test("deleting a Moment the Scenario doesn't have changes nothing", () => {
  const before = scenario({ moments: [aliceDies], streams: [stream()] });

  expect(deleteMoment(before, "carol-dies")).toEqual(before);
});

test("the uses of a Moment are the Streams anchored to it and the Calculated Moments it is a source of", () => {
  const pension = stream({ stop: { kind: "moment", momentId: "bob-dies" } });
  const salary = stream({ id: "salary", name: "Salary" });

  const uses = usesOfMoment(
    scenario({
      moments: [aliceDies, bobDies, firstDies],
      streams: [pension, salary],
    }),
    "bob-dies",
  );

  expect(uses).toEqual({ streams: [pension], calculatedMoments: [firstDies] });
});
