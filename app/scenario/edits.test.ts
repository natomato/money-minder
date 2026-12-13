import type {
  EditableMoment,
  EditableScenario,
  EditableStream,
  EndpointChoice,
} from "./edits";
import {
  addMoment,
  addPeople,
  addPerson,
  addStream,
  deletedMoments,
  deleteMoment,
  deleteStream,
  deleteUnusedMomentsCreatedForStreams,
  Refusal,
  removePerson,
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

function offset(id: string, offsetOf: string, years: number): EditableMoment {
  return {
    id,
    name: id,
    color: "green",
    year: null,
    calculation: { rule: "offset", offsetOf, years },
    createdForStream: false,
  };
}

function stream(overrides: Partial<EditableStream> = {}): EditableStream {
  return {
    id: "pension",
    name: "Pension",
    start: { kind: "moment", momentId: "now", inclusive: true, linkOrder: 0 },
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

test("a Moment can't be calculated from a Moment the Scenario doesn't have", () => {
  const result = addMoment(scenario({ moments: [aliceDies] }), {
    id: "first-dies",
    name: "First Person dies",
    color: "red",
    calculation: { rule: "earliest", sourceIds: ["alice-dies", "carol-dies"] },
  });

  expect(result).toEqual(
    new Refusal("A Moment can be calculated only from this Scenario's Moments"),
  );
});

test("a Simple Moment that a Compared Moment compares stays a Simple Moment", () => {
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
      "Bob dies is compared by a Compared Moment, so it stays a Simple Moment",
    ),
  );
});

test("a Simple Moment that a Compared Moment compares can move to another Year", () => {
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
  const sellOldHouse = {
    ...offset("sell-old-house", "move-to-ohio", 1),
    name: "Sell the old house",
  };
  const alicesJob = stream({
    id: "alices-job",
    name: "Alice's job",
    start: { kind: "moment", momentId: "now", inclusive: true, linkOrder: 0 },
    stop: {
      kind: "moment",
      momentId: "move-to-ohio",
      inclusive: true,
      linkOrder: 0,
    },
  });
  const ohioRent = stream({
    id: "ohio-rent",
    name: "Ohio rent",
    start: {
      kind: "moment",
      momentId: "move-to-ohio",
      inclusive: true,
      linkOrder: 0,
    },
    stop: {
      kind: "moment",
      momentId: "bob-dies",
      inclusive: true,
      linkOrder: 0,
    },
  });
  const ohioTaxes = stream({
    id: "ohio-taxes",
    name: "Ohio taxes",
    start: {
      kind: "moment",
      momentId: "move-to-ohio",
      inclusive: true,
      linkOrder: 0,
    },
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
  const pension = stream({
    stop: {
      kind: "moment",
      momentId: "bob-dies",
      inclusive: true,
      linkOrder: 0,
    },
  });

  const result = deleteMoment(
    scenario({ moments: [retire, bobDies], streams: [pension] }),
    "retire",
  );

  expect(result).toEqual(scenario({ moments: [bobDies], streams: [pension] }));
});

test("a Calculated Moment nothing uses can be deleted, leaving its inputs", () => {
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

test("the uses of a Moment are the Streams anchored to it and the Calculated Moments it is an input of", () => {
  const pension = stream({
    stop: {
      kind: "moment",
      momentId: "bob-dies",
      inclusive: true,
      linkOrder: 0,
    },
  });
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
          start: {
            kind: "moment",
            momentId: "camper-loan-starts",
            inclusive: true,
            linkOrder: 1,
          },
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
    start: {
      kind: "moment",
      momentId: "sell-cleveland-land",
      inclusive: true,
      linkOrder: 0,
    },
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
      start: {
        kind: "moment",
        momentId: "buy-camper",
        inclusive: true,
      },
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
      start: {
        kind: "moment",
        momentId: "buy-camper",
        inclusive: true,
      },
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
    start: {
      kind: "moment",
      momentId: "retire",
      inclusive: true,
      linkOrder: 0,
    },
    stop: {
      kind: "moment",
      momentId: "bob-dies",
      inclusive: true,
      linkOrder: 0,
    },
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
    stop: {
      kind: "moment",
      momentId: "salary-stops",
      inclusive: true,
      linkOrder: 0,
    },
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
          stop: {
            kind: "moment",
            momentId: "salary-stops-2",
            inclusive: true,
            linkOrder: 1,
          },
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

describe("the default for a new Anchor", () => {
  /** The Inclusive choice of each Anchor in a Scenario, by Stream and side. */
  function inclusiveChoices({ streams }: EditableScenario) {
    return Object.fromEntries(
      streams.flatMap(({ name, start, stop }) =>
        (
          [
            ["start", start],
            ["stop", stop],
          ] as const
        ).flatMap(([side, endpoint]) =>
          endpoint.kind === "moment"
            ? [[`${name} ${side}`, endpoint.inclusive]]
            : [],
        ),
      ),
    );
  }

  const nowMoment = simple("now", 2026);

  /** Use case 5: Duplex living creates "Move into duplex"; Current living links to it second, as its stop. */
  function duplexHandover() {
    const withDuplex = addStream(
      scenario({ moments: [nowMoment, bobDies] }),
      {
        id: "duplex-living",
        name: "Duplex living",
        color: "GREEN",
        start: { kind: "typedYear", year: 2031 },
        stop: { kind: "moment", momentId: "bob-dies" },
      },
      ids("move-into-duplex"),
    ) as EditableScenario;
    return addStream(
      withDuplex,
      {
        id: "current-living",
        name: "Current living",
        color: "BLUE",
        start: { kind: "moment", momentId: "now" },
        stop: { kind: "moment", momentId: "move-into-duplex" },
      },
      ids(),
    ) as EditableScenario;
  }

  test("the first Stream linked to a Moment is Inclusive, and a later Stream on the opposite side is Exclusive (use case 5)", () => {
    expect(inclusiveChoices(duplexHandover())).toEqual({
      "Duplex living start": true,
      "Duplex living stop": true,
      "Current living start": true,
      "Current living stop": false,
    });
  });

  test("home nursing runs through the Moment it created, and the nursing home defaults to after it (use case 6)", () => {
    const withHomeNursing = addStream(
      scenario({ moments: [bobDies] }),
      {
        id: "home-nursing",
        name: "Home nursing",
        color: "GREEN",
        start: { kind: "typedYear", year: 2033 },
        stop: { kind: "typedYear", year: 2040 },
      },
      ids("bob-needs-home-nursing", "bob-moves-to-nursing-home"),
    ) as EditableScenario;
    const result = addStream(
      withHomeNursing,
      {
        id: "nursing-home",
        name: "Nursing home",
        color: "RED",
        start: { kind: "moment", momentId: "bob-moves-to-nursing-home" },
        stop: { kind: "moment", momentId: "bob-dies" },
      },
      ids(),
    ) as EditableScenario;

    expect(inclusiveChoices(result)).toEqual({
      "Home nursing start": true,
      "Home nursing stop": true,
      "Nursing home start": false,
      "Nursing home stop": true,
    });
  });

  test("Together runs through the first death, and Solo living defaults to after it (use case 11)", () => {
    const lastDies = compared("last-dies", "latest", [
      "alice-dies",
      "bob-dies",
    ]);
    const withTogether = addStream(
      scenario({
        moments: [nowMoment, aliceDies, bobDies, firstDies, lastDies],
      }),
      {
        id: "together",
        name: "Together",
        color: "BLUE",
        start: { kind: "moment", momentId: "now" },
        stop: { kind: "moment", momentId: "first-dies" },
      },
      ids(),
    ) as EditableScenario;
    const result = addStream(
      withTogether,
      {
        id: "solo-living",
        name: "Solo living",
        color: "GREEN",
        start: { kind: "moment", momentId: "first-dies" },
        stop: { kind: "moment", momentId: "last-dies" },
      },
      ids(),
    ) as EditableScenario;

    expect(inclusiveChoices(result)).toEqual({
      "Together start": true,
      "Together stop": true,
      "Solo living start": false,
      "Solo living stop": true,
    });
  });

  test("a later Stream on the same side as the first is Inclusive", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const pension = stream({
      start: {
        kind: "moment",
        momentId: "retire",
        inclusive: true,
        linkOrder: 0,
      },
    });

    const result = addStream(
      scenario({ moments: [retire], streams: [pension] }),
      {
        id: "annuity",
        name: "Annuity",
        color: "GREEN",
        start: { kind: "moment", momentId: "retire" },
        stop: { kind: "length", years: 10 },
      },
      ids(),
    ) as EditableScenario;

    expect(inclusiveChoices(result)).toEqual({
      "Pension start": true,
      "Annuity start": true,
    });
  });

  test("a choice the owner makes replaces the default", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const salary = stream({
      id: "salary",
      name: "Salary",
      start: { kind: "moment", momentId: "now", inclusive: true, linkOrder: 0 },
      stop: {
        kind: "moment",
        momentId: "retire",
        inclusive: true,
        linkOrder: 0,
      },
    });

    const result = addStream(
      scenario({ moments: [nowMoment, retire], streams: [salary] }),
      {
        id: "pension",
        name: "Pension",
        color: "GREEN",
        start: {
          kind: "moment",
          momentId: "retire",
          inclusive: true,
        },
        stop: { kind: "typedYear", year: 2050, inclusive: false },
      },
      ids("pension-stops"),
    ) as EditableScenario;

    expect(inclusiveChoices(result)).toEqual({
      "Salary start": true,
      "Salary stop": true,
      "Pension start": true,
      "Pension stop": false,
    });
  });

  test("an Anchor keeps its choice when the first Stream linked to its Moment is deleted", () => {
    const afterDelete = deleteStream(
      duplexHandover(),
      "duplex-living",
    ) as EditableScenario;
    const currentLiving = afterDelete.streams[0];
    // Saving Current living again without choosing keeps the stored choice,
    // though it is now the only Stream linked to "Move into duplex".
    const afterSave = updateStream(
      afterDelete,
      {
        id: "current-living",
        name: "Current living",
        color: "BLUE",
        start: { kind: "moment", momentId: "now" },
        stop: { kind: "moment", momentId: "move-into-duplex" },
      },
      ids(),
    ) as EditableScenario;

    expect(currentLiving.stop).toEqual({
      kind: "moment",
      momentId: "move-into-duplex",
      inclusive: false,
      linkOrder: 4,
    });
    expect(inclusiveChoices(afterSave)).toEqual({
      "Current living start": true,
      "Current living stop": false,
    });
  });

  test("relinking a Stream to another Moment gives that Anchor the default afresh", () => {
    const moveToOhio = {
      ...simple("move-to-ohio", 2030),
      name: "Move to Ohio",
    };
    const alicesJob = stream({
      id: "alices-job",
      name: "Alice's job",
      start: { kind: "moment", momentId: "now", inclusive: true, linkOrder: 0 },
      stop: {
        kind: "moment",
        momentId: "move-to-ohio",
        inclusive: true,
        linkOrder: 0,
      },
    });
    const ohioRent = stream({
      id: "ohio-rent",
      name: "Ohio rent",
      start: {
        kind: "moment",
        momentId: "now",
        inclusive: false,
        linkOrder: 0,
      },
      stop: { kind: "length", years: 5 },
    });

    const result = updateStream(
      scenario({
        moments: [nowMoment, moveToOhio],
        streams: [alicesJob, ohioRent],
      }),
      {
        id: "ohio-rent",
        name: "Ohio rent",
        color: "BLUE",
        start: { kind: "moment", momentId: "move-to-ohio" },
        stop: { kind: "length", years: 5 },
      },
      ids(),
    ) as EditableScenario;

    expect(inclusiveChoices(result)).toEqual({
      "Alice's job start": true,
      "Alice's job stop": true,
      "Ohio rent start": false,
    });
  });

  test("the first Stream linked to a Moment is the one that linked first, so an older Stream anchored to it later isn't first", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const edit = (
      id: string,
      name: string,
      start: EndpointChoice,
      stop: EndpointChoice,
    ) => ({ id, name, color: "BLUE", start, stop });
    const atNow: EndpointChoice = { kind: "moment", momentId: "now" };
    const atRetire: EndpointChoice = { kind: "moment", momentId: "retire" };
    const tenYears: EndpointChoice = { kind: "length", years: 10 };

    // Salary is the oldest Stream, but links to "Retire" only after Pension.
    let current = addStream(
      scenario({ moments: [nowMoment, retire] }),
      edit("salary", "Salary", atNow, tenYears),
      ids(),
    ) as EditableScenario;
    current = addStream(
      current,
      edit("pension", "Pension", atRetire, tenYears),
      ids(),
    ) as EditableScenario;
    current = updateStream(
      current,
      edit("salary", "Salary", atNow, atRetire),
      ids(),
    ) as EditableScenario;
    current = addStream(
      current,
      edit("bridge-loan", "Bridge loan", atNow, atRetire),
      ids(),
    ) as EditableScenario;

    // Pension's start linked first, so a later stop runs until "Retire".
    expect(inclusiveChoices(current)).toEqual({
      "Salary start": true,
      "Salary stop": false,
      "Pension start": true,
      "Bridge loan start": true,
      "Bridge loan stop": false,
    });
  });
});

describe('the timeline: "Now", the Death Moments and "Last Person dies"', () => {
  const now: EditableMoment = {
    ...simple("now", 2030),
    name: "Now",
    timeline: "now",
  };
  const aliceDeath: EditableMoment = {
    ...simple("alice-dies", 2048),
    name: "Alice dies",
    deathOf: "alice",
  };
  const bobDeath: EditableMoment = {
    ...simple("bob-dies", 2050),
    name: "Bob dies",
    deathOf: "bob",
  };
  const lastPersonDies: EditableMoment = {
    ...compared("last-person-dies", "latest", ["alice-dies", "bob-dies"]),
    name: "Last Person dies",
    timeline: "lastPersonDies",
  };
  const household = scenario({
    moments: [now, aliceDeath, bobDeath, lastPersonDies],
  });

  test('"Now" can be moved', () => {
    const after = updateMoment(household, "now", {
      name: "Now",
      color: "blue",
      year: 2031,
    });

    expect(after).toEqual(
      scenario({
        moments: [{ ...now, year: 2031 }, aliceDeath, bobDeath, lastPersonDies],
      }),
    );
  });

  test('moving "Now" after "Last Person dies" is refused, since the timeline would have no Years', () => {
    expect(
      updateMoment(household, "now", {
        name: "Now",
        color: "blue",
        year: 2051,
      }),
    ).toEqual(
      new Refusal(
        '"Last Person dies" (2050) can\'t come before "Now" (2051): the timeline runs at "Now" through "Last Person dies"',
      ),
    );
  });

  test('moving the last Death Moment before "Now" is refused', () => {
    const bobAlone = removePerson(household, "alice");
    if (bobAlone instanceof Refusal) throw bobAlone;

    expect(
      updateMoment(bobAlone, "bob-dies", {
        name: "Bob dies",
        color: "blue",
        year: 2025,
      }),
    ).toEqual(
      new Refusal(
        '"Last Person dies" (2025) can\'t come before "Now" (2030): the timeline runs at "Now" through "Last Person dies"',
      ),
    );
  });

  test('removing the Person who dies last is refused when the others die before "Now"', () => {
    const aliceDiesEarly = updateMoment(household, "alice-dies", {
      name: "Alice dies",
      color: "blue",
      year: 2025,
    });
    if (aliceDiesEarly instanceof Refusal) throw aliceDiesEarly;

    expect(removePerson(aliceDiesEarly, "bob")).toEqual(
      new Refusal(
        '"Last Person dies" (2025) can\'t come before "Now" (2030): the timeline runs at "Now" through "Last Person dies"',
      ),
    );
  });

  test('"Now" can\'t be deleted', () => {
    expect(deleteMoment(household, "now")).toEqual(
      new Refusal(
        '"Now" starts the timeline, so it can be moved but not deleted',
      ),
    );
  });

  test('"Now" stays a Simple Moment', () => {
    const result = updateMoment(household, "now", {
      name: "Now",
      color: "blue",
      calculation: { rule: "earliest", sourceIds: ["alice-dies"] },
    });

    expect(result).toEqual(new Refusal('"Now" stays a Simple Moment'));
  });

  test('"Last Person dies" can\'t be deleted, and stays the latest of the Death Moments', () => {
    expect(deleteMoment(household, "last-person-dies")).toEqual(
      new Refusal(
        '"Last Person dies" ends the timeline, so it can\'t be deleted',
      ),
    );
    expect(
      updateMoment(household, "last-person-dies", {
        name: "Last Person dies",
        color: "red",
        calculation: {
          rule: "earliest",
          sourceIds: ["alice-dies", "bob-dies"],
        },
      }),
    ).toEqual(
      new Refusal(
        '"Last Person dies" is always the latest of the Death Moments',
      ),
    );
  });

  test('"Last Person dies" can be renamed', () => {
    const after = updateMoment(household, "last-person-dies", {
      name: "Both gone",
      color: "red",
      calculation: { rule: "latest", sourceIds: ["bob-dies", "alice-dies"] },
    });

    expect(after).toEqual(
      scenario({
        moments: [
          now,
          aliceDeath,
          bobDeath,
          {
            ...lastPersonDies,
            name: "Both gone",
            calculation: {
              rule: "latest",
              sourceIds: ["bob-dies", "alice-dies"],
            },
          },
        ],
      }),
    );
  });

  test("a Death Moment is deleted only by removing its Person", () => {
    expect(deleteMoment(household, "alice-dies")).toEqual(
      new Refusal(
        "Alice dies is a Person's Death Moment, so it goes only when its Person is removed",
      ),
    );
  });

  test('"Now" and the Death Moments survive the tidying up of unused Moments, even created for a Stream', () => {
    const createdForStreams = scenario({
      moments: [
        { ...now, createdForStream: true },
        { ...aliceDeath, createdForStream: true },
        { ...bobDeath, createdForStream: true },
        { ...lastPersonDies, createdForStream: true },
      ],
    });

    expect(deleteUnusedMomentsCreatedForStreams(createdForStreams)).toEqual(
      createdForStreams,
    );
  });

  test('adding a Person adds their Death Moment to "Last Person dies"', () => {
    const after = addPerson(
      household,
      { personId: "carol", name: "Carol", color: "green", year: 2055 },
      "carol-dies",
    );

    const carolDeath: EditableMoment = {
      id: "carol-dies",
      name: "Carol dies",
      color: "green",
      year: 2055,
      calculation: null,
      createdForStream: false,
      deathOf: "carol",
    };
    expect(after).toEqual(
      scenario({
        moments: [
          now,
          aliceDeath,
          bobDeath,
          {
            ...lastPersonDies,
            calculation: {
              rule: "latest",
              sourceIds: ["alice-dies", "bob-dies", "carol-dies"],
            },
          },
          carolDeath,
        ],
      }),
    );
  });

  test('removing a Person removes their Death Moment, also from "Last Person dies"', () => {
    const after = removePerson(household, "alice");

    expect(after).toEqual(
      scenario({
        moments: [
          now,
          bobDeath,
          {
            ...lastPersonDies,
            calculation: { rule: "latest", sourceIds: ["bob-dies"] },
          },
        ],
      }),
    );
  });

  test("removing a Person whose Death Moment is in use is refused, listing what uses it", () => {
    const firstPersonDies = {
      ...compared("first-dies", "earliest", ["alice-dies", "bob-dies"]),
      name: "First Person dies",
    };
    const pension = stream({
      name: "Alice's pension",
      stop: {
        kind: "moment",
        momentId: "alice-dies",
        inclusive: true,
        linkOrder: 0,
      },
    });

    const result = removePerson(
      scenario({
        moments: [...household.moments, firstPersonDies],
        streams: [pension],
      }),
      "alice",
    );

    expect(result).toEqual(
      new Refusal(
        "Alice dies is in use, so its Person can't be removed. Change what uses it first",
        ["Stream: Alice's pension", "Calculated Moment: First Person dies"],
      ),
    );
  });

  test('a new Household is refused when every Person dies before "Now", but not when one dies at or after it', () => {
    const noPeople = scenario({
      moments: [
        now,
        {
          ...lastPersonDies,
          calculation: { rule: "latest", sourceIds: [] },
        },
      ],
    });
    const alice = { personId: "alice", name: "Alice", color: "blue" };
    const bob = { personId: "bob", name: "Bob", color: "blue" };

    expect(
      addPeople(noPeople, [
        { person: { ...alice, year: 2025 }, momentId: "alice-dies" },
        { person: { ...bob, year: 2028 }, momentId: "bob-dies" },
      ]),
    ).toEqual(
      new Refusal(
        '"Last Person dies" (2028) can\'t come before "Now" (2030): the timeline runs at "Now" through "Last Person dies"',
      ),
    );
    // Alice dying before "Now" is fine while Bob dies after it.
    expect(
      addPeople(noPeople, [
        { person: { ...alice, year: 2025 }, momentId: "alice-dies" },
        { person: { ...bob, year: 2050 }, momentId: "bob-dies" },
      ]),
    ).not.toBeInstanceOf(Refusal);
  });

  test("removing the last Person is refused", () => {
    const alone = removePerson(household, "alice");
    if (alone instanceof Refusal) throw alone;

    expect(removePerson(alone, "bob")).toEqual(
      new Refusal(
        "A Scenario has at least one Person, so the last can't be removed",
      ),
    );
  });
});

describe("Compared and Offset Moments", () => {
  test("an Offset Moment can be added, N Years before or after one Simple or Compared Moment", () => {
    const lastDies = compared("last-dies", "latest", [
      "alice-dies",
      "bob-dies",
    ]);

    const result = addMoment(
      scenario({ moments: [aliceDies, bobDies, lastDies] }),
      {
        id: "move-to-nursing-home",
        name: "Move to nursing home",
        color: "green",
        calculation: { rule: "offset", offsetOf: "last-dies", years: -2 },
      },
    );

    expect(result).toEqual(
      scenario({
        moments: [
          aliceDies,
          bobDies,
          lastDies,
          {
            id: "move-to-nursing-home",
            name: "Move to nursing home",
            color: "green",
            year: null,
            calculation: { rule: "offset", offsetOf: "last-dies", years: -2 },
            createdForStream: false,
          },
        ],
      }),
    );
  });

  test('a Compared Moment can compare a single Simple Moment, so "Last Person dies" works for a Household of one', () => {
    const result = addMoment(scenario({ moments: [aliceDies] }), {
      id: "last-dies",
      name: "Last Person dies",
      color: "red",
      calculation: { rule: "latest", sourceIds: ["alice-dies"] },
    });

    expect(result).not.toBeInstanceOf(Refusal);
  });

  test("a Compared Moment taking an Offset Moment is refused: two Moments defined from each other (use case 12)", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const bobTurns65 = {
      ...simple("bob-turns-65", 2038),
      name: "Bob turns 65",
    };
    const mortgagePaidOff = {
      ...offset("mortgage-paid-off", "retire", -3),
      name: "Mortgage paid off",
    };
    const before = scenario({
      moments: [retire, bobTurns65, mortgagePaidOff],
    });

    const result = updateMoment(before, "retire", {
      name: "Retire",
      color: "blue",
      calculation: {
        rule: "latest",
        sourceIds: ["bob-turns-65", "mortgage-paid-off"],
      },
    });

    expect(result).toEqual(
      new Refusal(
        "Mortgage paid off is an Offset Moment, and nothing can use an Offset Moment as its input",
      ),
    );
  });

  test("an Offset Moment taking an Offset Moment is refused", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const pensionStarts = {
      ...offset("pension-starts", "retire", 1),
      name: "Pension starts",
    };

    const result = addMoment(scenario({ moments: [retire, pensionStarts] }), {
      id: "pension-review",
      name: "Pension review",
      color: "green",
      calculation: { rule: "offset", offsetOf: "pension-starts", years: 5 },
    });

    expect(result).toEqual(
      new Refusal(
        "Pension starts is an Offset Moment, and nothing can use an Offset Moment as its input",
      ),
    );
  });

  test("a Compared Moment taking a Compared Moment is refused", () => {
    const result = addMoment(
      scenario({ moments: [aliceDies, bobDies, firstDies] }),
      {
        id: "later",
        name: "Later",
        color: "green",
        calculation: { rule: "latest", sourceIds: ["first-dies", "bob-dies"] },
      },
    );

    expect(result).toEqual(
      new Refusal("A Compared Moment compares only Simple Moments"),
    );
  });

  test("an Offset Moment of a Moment the Scenario doesn't have, or of itself, is refused", () => {
    const before = scenario({ moments: [aliceDies] });

    expect(
      addMoment(before, {
        id: "later",
        name: "Later",
        color: "green",
        calculation: { rule: "offset", offsetOf: "carol-dies", years: 1 },
      }),
    ).toEqual(
      new Refusal(
        "A Moment can be calculated only from this Scenario's Moments",
      ),
    );
    expect(
      updateMoment(before, "alice-dies", {
        name: "Alice dies",
        color: "blue",
        calculation: { rule: "offset", offsetOf: "alice-dies", years: 1 },
      }),
    ).toEqual(new Refusal("A Moment can't be calculated from itself"));
  });

  test("the input of an Offset Moment can't become an Offset Moment itself", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const pensionStarts = offset("pension-starts", "retire", 1);

    const result = updateMoment(
      scenario({ moments: [aliceDies, retire, pensionStarts] }),
      "retire",
      {
        name: "Retire",
        color: "blue",
        calculation: { rule: "offset", offsetOf: "alice-dies", years: -5 },
      },
    );

    expect(result).toEqual(
      new Refusal(
        "Retire is the input of an Offset Moment, so it can't be an Offset Moment itself",
      ),
    );
  });

  test("the input of an Offset Moment can become a Compared Moment", () => {
    const retire = { ...simple("retire", 2040), name: "Retire" };
    const pensionStarts = offset("pension-starts", "retire", 1);

    const result = updateMoment(
      scenario({ moments: [aliceDies, bobDies, retire, pensionStarts] }),
      "retire",
      {
        name: "Retire",
        color: "blue",
        calculation: { rule: "latest", sourceIds: ["alice-dies", "bob-dies"] },
      },
    );

    expect(result).not.toBeInstanceOf(Refusal);
  });

  test("an Offset Moment is one of the uses of its input", () => {
    const sellOldHouse = offset("sell-old-house", "bob-dies", 1);

    expect(
      usesOfMoment(scenario({ moments: [bobDies, sellOldHouse] }), "bob-dies"),
    ).toEqual({ streams: [], calculatedMoments: [sellOldHouse] });
  });

  test('dropping the camper deletes "Sell camper" and then "Buy camper", and lists both (use case 23, step 5)', () => {
    const buyCamper = createdForStream("buy-camper", "Buy camper", 2029);
    const sellCamper = {
      ...offset("sell-camper", "buy-camper", 10),
      name: "Sell camper",
      createdForStream: true,
    };
    const camperInsurance = stream({
      id: "camper-insurance",
      name: "Camper insurance",
      start: {
        kind: "moment",
        momentId: "buy-camper",
        inclusive: true,
        linkOrder: 0,
      },
      stop: {
        kind: "moment",
        momentId: "sell-camper",
        inclusive: true,
        linkOrder: 0,
      },
    });
    const camperPurchase = stream({
      id: "camper-purchase",
      name: "Camper purchase",
      start: {
        kind: "moment",
        momentId: "buy-camper",
        inclusive: true,
        linkOrder: 0,
      },
      stop: { kind: "length", years: 1 },
    });
    const before = scenario({
      moments: [bobDies, buyCamper, sellCamper],
      streams: [camperPurchase, camperInsurance],
    });

    const purchaseGone = deleteStream(
      before,
      "camper-purchase",
    ) as EditableScenario;
    const after = deleteStream(
      purchaseGone,
      "camper-insurance",
    ) as EditableScenario;

    expect(deletedMoments(before, purchaseGone)).toEqual([]);
    expect(after).toEqual(scenario({ moments: [bobDies] }));
    expect(deletedMoments(purchaseGone, after).map((m) => m.name)).toEqual([
      "Buy camper",
      "Sell camper",
    ]);
  });

  test("deleting a Calculated Moment deletes the Moment created for a Stream it leaves unused", () => {
    const buyCamper = createdForStream("buy-camper", "Buy camper", 2029);
    const sellCamper = offset("sell-camper", "buy-camper", 10);
    const before = scenario({ moments: [bobDies, buyCamper, sellCamper] });

    const after = deleteMoment(before, "sell-camper") as EditableScenario;

    expect(after).toEqual(scenario({ moments: [bobDies] }));
    expect(deletedMoments(before, after)).toEqual([buyCamper, sellCamper]);
  });

  test("changing an Offset Moment's input deletes the Moment created for a Stream it leaves unused", () => {
    const buyCamper = createdForStream("buy-camper", "Buy camper", 2029);
    const sellCamper = offset("sell-camper", "buy-camper", 10);

    const after = updateMoment(
      scenario({ moments: [bobDies, buyCamper, sellCamper] }),
      "sell-camper",
      {
        name: "sell-camper",
        color: "green",
        calculation: { rule: "offset", offsetOf: "bob-dies", years: -1 },
      },
    );

    expect(after).toEqual(
      scenario({
        moments: [
          bobDies,
          {
            ...sellCamper,
            calculation: { rule: "offset", offsetOf: "bob-dies", years: -1 },
          },
        ],
      }),
    );
  });
});
