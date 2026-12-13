import type { EditableMoment, EditableScenario, EditableStream } from "./edits";
import {
  addMoment,
  deleteMoment,
  Refusal,
  updateMoment,
  usesOfMoment,
} from "./edits";

function scenario(overrides: Partial<EditableScenario> = {}): EditableScenario {
  return { moments: [], streams: [], ...overrides };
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

test("deleting a Moment in use is refused, listing the Streams and Calculated Moments that use it (use case 20)", () => {
  const moveToOhio = { ...simple("move-to-ohio", 2030), name: "Move to Ohio" };
  // 1 Year after "Move to Ohio" once Offset Moments exist; for now a
  // Calculated Moment with "Move to Ohio" as its only source.
  const sellOldHouse = {
    ...compared("sell-old-house", "latest", ["move-to-ohio"]),
    name: "Sell the old house",
  };
  const alicesJob = stream({
    id: "alices-job",
    name: "Alice's job",
    start: { kind: "year", year: 2025 },
    stop: { kind: "moment", momentId: "move-to-ohio" },
  });
  const ohioRent = stream({
    id: "ohio-rent",
    name: "Ohio rent",
    start: { kind: "moment", momentId: "move-to-ohio" },
    stop: { kind: "moment", momentId: "bob-dies" },
  });
  const ohioTaxes = stream({
    id: "ohio-taxes",
    name: "Ohio taxes",
    start: { kind: "moment", momentId: "move-to-ohio" },
    stop: { kind: "length", years: 10 },
  });
  const pension = stream();

  const result = deleteMoment(
    scenario({
      moments: [moveToOhio, bobDies, sellOldHouse],
      streams: [alicesJob, pension, ohioRent, ohioTaxes],
    }),
    "move-to-ohio",
  );

  expect(result).toEqual(
    new Refusal(
      "Move to Ohio is in use, so it can't be deleted. Change what uses it first",
      [
        "Stream: Alice's job",
        "Stream: Ohio rent",
        "Stream: Ohio taxes",
        "Calculated Moment: Sell the old house",
      ],
    ),
  );
});

test("a Moment nothing uses can be deleted", () => {
  const retire = simple("retire", 2040);
  const pension = stream({ stop: { kind: "moment", momentId: "bob-dies" } });

  const result = deleteMoment(
    scenario({ moments: [retire, bobDies], streams: [pension] }),
    "retire",
  );

  expect(result).toEqual(scenario({ moments: [bobDies], streams: [pension] }));
});

test("a Calculated Moment nothing uses can be deleted, leaving its sources", () => {
  const result = deleteMoment(
    scenario({ moments: [aliceDies, bobDies, firstDies] }),
    "first-dies",
  );

  expect(result).toEqual(scenario({ moments: [aliceDies, bobDies] }));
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
