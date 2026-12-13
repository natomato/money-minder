import type { EditableMoment, EditableScenario, EditableStream } from "./edits";
import {
  addMoment,
  addStream,
  deletedMoments,
  deleteMoment,
  deleteStream,
  deleteUnusedMomentsCreatedForStreams,
  Refusal,
  updateMoment,
  updateStream,
  usesOfMoment,
} from "./edits";

function scenario(overrides: Partial<EditableScenario> = {}): EditableScenario {
  return { moments: [], streams: [], ...overrides };
}

function simple(id: string, year: number): EditableMoment {
  return {
    id,
    name: id,
    color: "blue",
    year,
    calculation: null,
    createdForStream: false,
  };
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
    createdForStream: false,
  };
}

function stream(overrides: Partial<EditableStream> = {}): EditableStream {
  return {
    id: "pension",
    name: "Pension",
    start: { kind: "moment", momentId: "now" },
    stop: { kind: "length", years: 10 },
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
          createdForStream: false,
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
          createdForStream: false,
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
    start: { kind: "moment", momentId: "now" },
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

/** Ids for the Moments an edit creates, in the order it asks for them. */
function ids(...list: string[]) {
  const queue = [...list];
  return () => {
    const id = queue.shift();
    if (id === undefined) throw new Error("no more ids");
    return id;
  };
}

test("a typed Year becomes a Simple Moment created for the Stream, named after the Stream and the side", () => {
  const result = addStream(
    scenario({ moments: [bobDies] }),
    {
      id: "camper-loan",
      name: "Camper loan",
      color: "GREEN",
      start: { kind: "typedYear", year: 2029 },
      stop: { kind: "length", years: 7 },
    },
    ids("camper-loan-starts"),
  );

  expect(result).toEqual(
    scenario({
      moments: [
        bobDies,
        {
          id: "camper-loan-starts",
          name: "Camper loan starts",
          color: "GREEN",
          year: 2029,
          calculation: null,
          createdForStream: true,
        },
      ],
      streams: [
        {
          id: "camper-loan",
          name: "Camper loan",
          start: { kind: "moment", momentId: "camper-loan-starts" },
          stop: { kind: "length", years: 7 },
        },
      ],
    }),
  );
});

function createdForStream(id: string, name: string, year: number) {
  return { ...simple(id, year), name, createdForStream: true };
}

test("deleting a Stream deletes the Moment created for it (use case 3)", () => {
  const sellLand = createdForStream(
    "sell-cleveland-land",
    "Sell Cleveland land",
    2032,
  );
  const landSale = stream({
    id: "land-sale",
    name: "Land sale",
    start: { kind: "moment", momentId: "sell-cleveland-land" },
    stop: { kind: "length", years: 1 },
  });
  const before = scenario({
    moments: [bobDies, sellLand],
    streams: [landSale],
  });

  const after = deleteStream(before, "land-sale");

  expect(after).toEqual(scenario({ moments: [bobDies] }));
  expect(deletedMoments(before, after as EditableScenario)).toEqual([sellLand]);
});

test("a shared Moment created for a Stream stays when that Stream is deleted, even renamed (use case 23, steps 1 to 4)", () => {
  // 1. "Camper loan" gets a typed 2029, which creates "Camper loan starts".
  const step1 = addStream(
    scenario(),
    {
      id: "camper-loan",
      name: "Camper loan",
      color: "GREEN",
      start: { kind: "typedYear", year: 2029 },
      stop: { kind: "length", years: 7 },
    },
    ids("buy-camper"),
  ) as EditableScenario;
  // 2. "Camper insurance" starts at the same Moment and runs until "Sell
  // camper", a typed 2039 created for the insurance. (10 Years after the
  // shared Moment once Offset Moments exist.)
  const step2 = addStream(
    step1,
    {
      id: "camper-insurance",
      name: "Camper insurance",
      color: "BLUE",
      start: { kind: "moment", momentId: "buy-camper" },
      stop: { kind: "typedYear", year: 2039 },
    },
    ids("sell-camper"),
  ) as EditableScenario;
  // 3. The shared Moment is renamed "Buy camper".
  const step3 = updateMoment(step2, "buy-camper", {
    name: "Buy camper",
    color: "GREEN",
    year: 2029,
  }) as EditableScenario;
  // 4. Paying cash: the loan goes, and "Camper purchase" starts at "Buy camper".
  const step4a = deleteStream(step3, "camper-loan") as EditableScenario;
  const step4 = addStream(
    step4a,
    {
      id: "camper-purchase",
      name: "Camper purchase",
      color: "RED",
      start: { kind: "moment", momentId: "buy-camper" },
      stop: { kind: "length", years: 1 },
    },
    ids(),
  ) as EditableScenario;

  expect(deletedMoments(step3, step4a)).toEqual([]);
  expect(step4.moments).toEqual([
    {
      id: "buy-camper",
      name: "Buy camper",
      color: "GREEN",
      year: 2029,
      calculation: null,
      createdForStream: true,
    },
    {
      id: "sell-camper",
      name: "Camper insurance stops",
      color: "BLUE",
      year: 2039,
      calculation: null,
      createdForStream: true,
    },
  ]);
  expect(step4.streams.map((s) => s.name)).toEqual([
    "Camper insurance",
    "Camper purchase",
  ]);
});

test("Moments the user created on their own stay when the last Stream using them is deleted", () => {
  const retire = { ...simple("retire", 2040), name: "Retire" };
  const pension = stream({
    start: { kind: "moment", momentId: "retire" },
    stop: { kind: "moment", momentId: "bob-dies" },
  });

  const after = deleteStream(
    scenario({ moments: [retire, bobDies], streams: [pension] }),
    "pension",
  );

  expect(after).toEqual(scenario({ moments: [retire, bobDies] }));
});

test("a Moment created for a Stream goes when the Stream is changed to no longer use it", () => {
  const salaryStops = createdForStream("salary-stops", "Salary stops", 2035);
  const salary = stream({
    id: "salary",
    name: "Salary",
    stop: { kind: "moment", momentId: "salary-stops" },
  });

  const after = updateStream(
    scenario({ moments: [bobDies, salaryStops], streams: [salary] }),
    {
      id: "salary",
      name: "Salary",
      color: "BLUE",
      start: salary.start,
      stop: { kind: "typedYear", year: 2037 },
    },
    ids("salary-stops-2"),
  );

  expect(after).toEqual(
    scenario({
      moments: [
        bobDies,
        {
          id: "salary-stops-2",
          name: "Salary stops",
          color: "BLUE",
          year: 2037,
          calculation: null,
          createdForStream: true,
        },
      ],
      streams: [
        {
          ...salary,
          stop: { kind: "moment", momentId: "salary-stops-2" },
        },
      ],
    }),
  );
});

test("tidying up repeats, so a Moment created for a Stream goes with the Calculated Moment that was its last use", () => {
  const sellCamper = createdForStream("sell-camper", "Sell camper", 2039);
  const lastUse = {
    ...compared("camper-gone", "latest", ["sell-camper"]),
    createdForStream: true,
  };
  const before = scenario({ moments: [bobDies, sellCamper, lastUse] });

  const after = deleteUnusedMomentsCreatedForStreams(before);

  expect(after).toEqual(scenario({ moments: [bobDies] }));
  expect(deletedMoments(before, after)).toEqual([sellCamper, lastUse]);
});
