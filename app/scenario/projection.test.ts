import type { ScenarioInput, StreamInput } from "./projection";
import { projectScenario } from "./projection";

function scenario(overrides: Partial<ScenarioInput> = {}): ScenarioInput {
  return {
    firstYear: 2030,
    lastYear: 2034,
    startingBalance: 0,
    people: [],
    moments: [],
    streams: [],
    ...overrides,
  };
}

function income(overrides: Partial<StreamInput> = {}): StreamInput {
  return {
    id: "salary",
    direction: "income",
    amountPerYear: 100,
    start: { kind: "year", year: 2030 },
    stop: { kind: "year", year: 2034 },
    ...overrides,
  };
}

test("a Stream anchored to Years contributes its amount in every Year it covers", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "year", year: 2031 },
          stop: { kind: "year", year: 2033 },
        }),
      ],
    }),
  );

  expect(projection.years).toEqual([2030, 2031, 2032, 2033, 2034]);
  expect(projection.streams[0]).toMatchObject({
    firstYear: 2031,
    lastYear: 2033,
    isInvalid: false,
    yearlyAmounts: [0, 100, 100, 100, 0],
  });
});

test("a Stream anchored to Moments moves when a Moment's Year moves", () => {
  const pension = income({
    start: { kind: "moment", momentId: "retire" },
    stop: { kind: "moment", momentId: "dies" },
  });
  const before = projectScenario(
    scenario({
      moments: [
        { id: "retire", year: 2031 },
        { id: "dies", year: 2032 },
      ],
      streams: [pension],
    }),
  );
  const after = projectScenario(
    scenario({
      moments: [
        { id: "retire", year: 2031 },
        { id: "dies", year: 2034 },
      ],
      streams: [pension],
    }),
  );

  expect(before.streams[0].yearlyAmounts).toEqual([0, 100, 100, 0, 0]);
  expect(after.streams[0].yearlyAmounts).toEqual([0, 100, 100, 100, 100]);
});

test("a Length of 1 covers exactly one Year", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "year", year: 2032 },
          stop: { kind: "length", years: 1 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: 2032,
    lastYear: 2032,
    yearlyAmounts: [0, 0, 100, 0, 0],
  });
});

test("a Length at the start counts back from the stop", () => {
  const projection = projectScenario(
    scenario({
      moments: [{ id: "sell-house", year: 2033 }],
      streams: [
        income({
          start: { kind: "length", years: 3 },
          stop: { kind: "moment", momentId: "sell-house" },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: 2031,
    lastYear: 2033,
    yearlyAmounts: [0, 100, 100, 100, 0],
  });
});

test("a Stream whose stop is before its start is an Invalid Stream contributing nothing", () => {
  const projection = projectScenario(
    scenario({
      moments: [{ id: "dies", year: 2031 }],
      streams: [
        income({
          start: { kind: "year", year: 2033 },
          stop: { kind: "moment", momentId: "dies" },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: 2033,
    lastYear: 2031,
    isInvalid: true,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test("a Stream anchored to a missing Moment is an Invalid Stream, not an error", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "moment", momentId: "deleted" },
          stop: { kind: "length", years: 2 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: null,
    lastYear: null,
    isInvalid: true,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test("each Year has total Income, total Expense, net change and Balance carried forward from the Starting Balance", () => {
  const projection = projectScenario(
    scenario({
      startingBalance: 1000,
      streams: [
        income({ amountPerYear: 300 }),
        income({
          id: "rent",
          direction: "expense",
          amountPerYear: 500,
          start: { kind: "year", year: 2032 },
          stop: { kind: "length", years: 2 },
        }),
      ],
    }),
  );

  expect(projection.yearly).toEqual([
    { year: 2030, income: 300, expense: 0, netChange: 300, balance: 1300 },
    { year: 2031, income: 300, expense: 0, netChange: 300, balance: 1600 },
    { year: 2032, income: 300, expense: 500, netChange: -200, balance: 1400 },
    { year: 2033, income: 300, expense: 500, netChange: -200, balance: 1200 },
    { year: 2034, income: 300, expense: 0, netChange: 300, balance: 1500 },
  ]);
});

test("each Person's age is given for every Year", () => {
  const projection = projectScenario(
    scenario({
      firstYear: 2030,
      lastYear: 2032,
      people: [
        { id: "alice", birthYear: 1960 },
        { id: "bob", birthYear: 1965 },
      ],
    }),
  );

  expect(projection.ages).toEqual([
    { personId: "alice", ages: [70, 71, 72] },
    { personId: "bob", ages: [65, 66, 67] },
  ]);
});

test("a Stream running past either end of the timeline counts only within it", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          id: "early",
          start: { kind: "year", year: 2025 },
          stop: { kind: "year", year: 2031 },
        }),
        income({
          id: "late",
          start: { kind: "year", year: 2033 },
          stop: { kind: "year", year: 2040 },
        }),
      ],
    }),
  );

  const [early, late] = projection.streams;
  expect(early).toMatchObject({
    firstYear: 2025,
    lastYear: 2031,
    yearlyAmounts: [100, 100, 0, 0, 0],
    spanInTimeline: { firstYear: 2030, lastYear: 2031 },
  });
  expect(late).toMatchObject({
    firstYear: 2033,
    lastYear: 2040,
    yearlyAmounts: [0, 0, 0, 100, 100],
    spanInTimeline: { firstYear: 2033, lastYear: 2034 },
  });
  expect(projection.yearly[4].balance).toBe(400);
});

test("a Stream entirely outside the timeline contributes nothing and has no span in it", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "year", year: 2040 },
          stop: { kind: "length", years: 3 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    isInvalid: false,
    yearlyAmounts: [0, 0, 0, 0, 0],
    spanInTimeline: null,
  });
});

test("an Invalid Stream has no span in the timeline", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "year", year: 2033 },
          stop: { kind: "year", year: 2031 },
        }),
      ],
    }),
  );

  expect(projection.streams[0].spanInTimeline).toBeNull();
});

test("a Scenario with no Streams has a flat Balance equal to the Starting Balance", () => {
  const projection = projectScenario(scenario({ startingBalance: 5000 }));

  expect(projection.yearly.map((y) => y.balance)).toEqual([
    5000, 5000, 5000, 5000, 5000,
  ]);
});

test("a Stream with a Length for both its start and stop is an Invalid Stream", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "length", years: 2 },
          stop: { kind: "length", years: 2 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    isInvalid: true,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test("a Stream with a Length below 1 is an Invalid Stream", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "year", year: 2031 },
          stop: { kind: "length", years: 0 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    isInvalid: true,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test.each([
  {
    combination: "Moment to Year",
    start: { kind: "moment", momentId: "retire" },
    stop: { kind: "year", year: 2033 },
    covered: [0, 100, 100, 100, 0],
  },
  {
    combination: "Year to Moment",
    start: { kind: "year", year: 2030 },
    stop: { kind: "moment", momentId: "retire" },
    covered: [100, 100, 0, 0, 0],
  },
  {
    combination: "Moment to Length",
    start: { kind: "moment", momentId: "retire" },
    stop: { kind: "length", years: 2 },
    covered: [0, 100, 100, 0, 0],
  },
  {
    combination: "Length to Year",
    start: { kind: "length", years: 2 },
    stop: { kind: "year", year: 2034 },
    covered: [0, 0, 0, 100, 100],
  },
] as const)(
  "a Stream from $combination covers the Years its start and stop resolve to",
  ({ start, stop, covered }) => {
    const projection = projectScenario(
      scenario({
        moments: [{ id: "retire", year: 2031 }],
        streams: [income({ start, stop })],
      }),
    );

    expect(projection.streams[0].yearlyAmounts).toEqual(covered);
  },
);

describe("Calculated Moments", () => {
  const moments = [
    { id: "alice-dies", year: 2033 },
    { id: "bob-dies", year: 2031 },
    {
      id: "first-dies",
      rule: "earliest" as const,
      sourceIds: ["alice-dies", "bob-dies"],
    },
    {
      id: "last-dies",
      rule: "latest" as const,
      sourceIds: ["alice-dies", "bob-dies"],
    },
  ];

  test("a Calculated Moment resolves to the earliest or the latest Year of its sources", () => {
    const projection = projectScenario(scenario({ moments }));

    expect(projection.moments).toEqual([
      { id: "alice-dies", year: 2033 },
      { id: "bob-dies", year: 2031 },
      { id: "first-dies", year: 2031 },
      { id: "last-dies", year: 2033 },
    ]);
  });

  test("moving a source Moment moves the Streams anchored to a Calculated Moment", () => {
    const survivorPension = income({
      start: { kind: "moment", momentId: "first-dies" },
      stop: { kind: "moment", momentId: "last-dies" },
    });
    const before = projectScenario(
      scenario({ moments, streams: [survivorPension] }),
    );
    expect(before.streams[0]).toMatchObject({
      firstYear: 2031,
      lastYear: 2033,
      yearlyAmounts: [0, 100, 100, 100, 0],
    });

    const bobLivesLonger = moments.map((moment) =>
      moment.id === "bob-dies" ? { ...moment, year: 2034 } : moment,
    );
    const after = projectScenario(
      scenario({ moments: bobLivesLonger, streams: [survivorPension] }),
    );
    expect(after.streams[0]).toMatchObject({
      firstYear: 2033,
      lastYear: 2034,
      yearlyAmounts: [0, 0, 0, 100, 100],
    });
  });

  test("a Calculated Moment with no fixed source has no Year, and Streams anchored to it are Invalid Streams", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "first-dies", rule: "earliest", sourceIds: ["missing"] },
          { id: "nested", rule: "latest", sourceIds: ["first-dies"] },
        ],
        streams: [
          income({ start: { kind: "moment", momentId: "first-dies" } }),
        ],
      }),
    );

    expect(projection.moments).toEqual([
      { id: "first-dies", year: null },
      { id: "nested", year: null },
    ]);
    expect(projection.streams[0]).toMatchObject({
      isInvalid: true,
      yearlyAmounts: [0, 0, 0, 0, 0],
    });
  });
});
