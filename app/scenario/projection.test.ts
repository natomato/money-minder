import type { Anchor, ScenarioInput, StreamInput } from "./projection";
import { projectScenario } from "./projection";

/**
 * An Inclusive Anchor to a Simple Moment in this Year: a start at it or a
 * stop through it. `scenario` adds the Moment.
 */
function at(year: number): Anchor {
  return { kind: "moment", momentId: `moment-${year}`, inclusive: true };
}

/**
 * An Exclusive Anchor to a Simple Moment in this Year: a start after it or a
 * stop until it. `scenario` adds the Moment.
 */
function exclusive(year: number): Anchor {
  return { kind: "moment", momentId: `moment-${year}`, inclusive: false };
}

/**
 * A Scenario with the timeline 2030 to 2034, plus a Simple Moment for each
 * Year its Streams are anchored to with `at`.
 */
function scenario(overrides: Partial<ScenarioInput> = {}): ScenarioInput {
  const base: ScenarioInput = {
    firstYear: 2030,
    lastYear: 2034,
    startingBalance: 0,
    people: [],
    moments: [],
    streams: [],
    ...overrides,
  };
  const yearMoments = base.streams.flatMap(({ start, stop }) =>
    [start, stop].flatMap((end) => {
      if (end.kind !== "moment") return [];
      const match = /^moment-(\d+)$/.exec(end.momentId);
      return match ? [{ id: end.momentId, year: Number(match[1]) }] : [];
    }),
  );
  const ids = new Set(base.moments.map((moment) => moment.id));
  const added = yearMoments.filter(
    (moment) => !ids.has(moment.id) && ids.add(moment.id),
  );
  return { ...base, moments: [...base.moments, ...added] };
}

function income(overrides: Partial<StreamInput> = {}): StreamInput {
  return {
    id: "salary",
    direction: "income",
    amountPerYear: 100,
    start: at(2030),
    stop: at(2034),
    ...overrides,
  };
}

test("a Stream contributes its amount in every Year it covers", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: at(2031),
          stop: at(2033),
        }),
      ],
    }),
  );

  expect(projection.years).toEqual([2030, 2031, 2032, 2033, 2034]);
  expect(projection.streams[0]).toMatchObject({
    firstYear: 2031,
    lastYear: 2033,
    yearlyAmounts: [0, 100, 100, 100, 0],
  });
});

test("a Stream anchored to Moments moves when a Moment's Year moves", () => {
  const pension = income({
    start: { kind: "moment", momentId: "retire", inclusive: true },
    stop: { kind: "moment", momentId: "dies", inclusive: true },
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
          start: at(2032),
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
          stop: { kind: "moment", momentId: "sell-house", inclusive: true },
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

test("a Stream whose stop is before its start is an Empty Stream: it adds nothing, has no span and isn't flagged", () => {
  const projection = projectScenario(
    scenario({
      moments: [{ id: "dies", year: 2031 }],
      streams: [
        income({
          start: at(2033),
          stop: { kind: "moment", momentId: "dies", inclusive: true },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: 2033,
    lastYear: 2031,
    spanInTimeline: null,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
  expect(projection.yearly.map((y) => y.balance)).toEqual([0, 0, 0, 0, 0]);
});

test("a Stream anchored to a missing Moment is an Empty Stream, not an error", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: { kind: "moment", momentId: "deleted", inclusive: true },
          stop: { kind: "length", years: 2 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    firstYear: null,
    lastYear: null,
    spanInTimeline: null,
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
          start: at(2032),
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
          start: at(2025),
          stop: at(2031),
        }),
        income({
          id: "late",
          start: at(2033),
          stop: at(2040),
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
          start: at(2040),
          stop: { kind: "length", years: 3 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    yearlyAmounts: [0, 0, 0, 0, 0],
    spanInTimeline: null,
  });
});

test("a Scenario with no Streams has a flat Balance equal to the Starting Balance", () => {
  const projection = projectScenario(scenario({ startingBalance: 5000 }));

  expect(projection.yearly.map((y) => y.balance)).toEqual([
    5000, 5000, 5000, 5000, 5000,
  ]);
});

test("a Stream with a Length for both its start and stop is an Empty Stream", () => {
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
    spanInTimeline: null,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test("a Stream with a Length below 1 is an Empty Stream", () => {
  const projection = projectScenario(
    scenario({
      streams: [
        income({
          start: at(2031),
          stop: { kind: "length", years: 0 },
        }),
      ],
    }),
  );

  expect(projection.streams[0]).toMatchObject({
    spanInTimeline: null,
    yearlyAmounts: [0, 0, 0, 0, 0],
  });
});

test.each([
  {
    combination: "Moment to Year",
    start: { kind: "moment", momentId: "retire", inclusive: true },
    stop: at(2033),
    covered: [0, 100, 100, 100, 0],
  },
  {
    combination: "Year to Moment",
    start: at(2030),
    stop: { kind: "moment", momentId: "retire", inclusive: true },
    covered: [100, 100, 0, 0, 0],
  },
  {
    combination: "Moment to Length",
    start: { kind: "moment", momentId: "retire", inclusive: true },
    stop: { kind: "length", years: 2 },
    covered: [0, 100, 100, 0, 0],
  },
  {
    combination: "Length to Year",
    start: { kind: "length", years: 2 },
    stop: at(2034),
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

describe("Compared Moments", () => {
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

  test("a Compared Moment resolves to the earliest or the latest Year of its Simple Moments", () => {
    const projection = projectScenario(scenario({ moments }));

    expect(projection.moments).toEqual([
      { id: "alice-dies", year: 2033 },
      { id: "bob-dies", year: 2031 },
      { id: "first-dies", year: 2031 },
      { id: "last-dies", year: 2033 },
    ]);
  });

  test("moving a source Moment moves the Streams anchored to a Compared Moment", () => {
    const survivorPension = income({
      start: { kind: "moment", momentId: "first-dies", inclusive: true },
      stop: { kind: "moment", momentId: "last-dies", inclusive: true },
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

  test("a Compared Moment with no Simple source has no Year, and Streams anchored to it are Empty Streams", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "first-dies", rule: "earliest", sourceIds: ["missing"] },
          { id: "nested", rule: "latest", sourceIds: ["first-dies"] },
        ],
        streams: [
          income({
            start: { kind: "moment", momentId: "first-dies", inclusive: true },
            stop: { kind: "length", years: 5 },
          }),
        ],
      }),
    );

    expect(projection.moments).toEqual([
      { id: "first-dies", year: null },
      { id: "nested", year: null },
    ]);
    expect(projection.streams[0]).toMatchObject({
      spanInTimeline: null,
      yearlyAmounts: [0, 0, 0, 0, 0],
    });
  });
});

describe("Offset Moments", () => {
  test("the nursing home covers Bob's last 3 Years and the lifestyle every Year before it (use case 7)", () => {
    const nursingHome = income({
      id: "nursing-home",
      direction: "expense",
      start: {
        kind: "moment",
        momentId: "move-to-nursing-home",
        inclusive: true,
      },
      stop: { kind: "moment", momentId: "bob-dies", inclusive: true },
    });
    const lifestyle = income({
      id: "lifestyle",
      direction: "expense",
      start: { kind: "moment", momentId: "now", inclusive: true },
      stop: {
        kind: "moment",
        momentId: "move-to-nursing-home",
        inclusive: false,
      },
    });

    const projection = projectScenario(
      scenario({
        firstYear: 2045,
        lastYear: 2050,
        moments: [
          { id: "now", year: 2045 },
          { id: "bob-dies", year: 2050 },
          { id: "move-to-nursing-home", offsetOf: "bob-dies", years: -2 },
        ],
        streams: [nursingHome, lifestyle],
      }),
    );

    expect(projection.moments).toContainEqual({
      id: "move-to-nursing-home",
      year: 2048,
    });
    expect(projection.streams[0]).toMatchObject({
      firstYear: 2048,
      lastYear: 2050,
      yearlyAmounts: [0, 0, 0, 100, 100, 100],
    });
    expect(projection.streams[1]).toMatchObject({
      firstYear: 2045,
      lastYear: 2047,
      yearlyAmounts: [100, 100, 100, 0, 0, 0],
    });
  });

  test('an Offset of "Last Person dies" follows whoever dies last (use case 7b)', () => {
    const moments = (aliceDies: number, bobDies: number) => [
      { id: "alice-dies", year: aliceDies },
      { id: "bob-dies", year: bobDies },
      {
        id: "move-to-nursing-home",
        offsetOf: "last-dies",
        years: -2,
      },
      {
        id: "last-dies",
        rule: "latest" as const,
        sourceIds: ["alice-dies", "bob-dies"],
      },
    ];
    const nursingHome = income({
      direction: "expense",
      start: {
        kind: "moment",
        momentId: "move-to-nursing-home",
        inclusive: true,
      },
      stop: { kind: "moment", momentId: "last-dies", inclusive: true },
    });

    const aliceLast = projectScenario(
      scenario({ moments: moments(2034, 2031), streams: [nursingHome] }),
    );
    const bobLast = projectScenario(
      scenario({ moments: moments(2031, 2033), streams: [nursingHome] }),
    );

    expect(aliceLast.streams[0].yearlyAmounts).toEqual([0, 0, 100, 100, 100]);
    expect(bobLast.streams[0].yearlyAmounts).toEqual([0, 100, 100, 100, 0]);
  });

  test("an Offset Moment counts Years after its input too", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "move-to-ohio", year: 2030 },
          { id: "sell-old-house", offsetOf: "move-to-ohio", years: 1 },
        ],
      }),
    );

    expect(projection.moments).toEqual([
      { id: "move-to-ohio", year: 2030 },
      { id: "sell-old-house", year: 2031 },
    ]);
  });

  test("an Offset Moment of an Offset Moment or of a missing Moment has no Year", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "retire", year: 2030 },
          { id: "pension-starts", offsetOf: "retire", years: 1 },
          { id: "nested", offsetOf: "pension-starts", years: 1 },
          { id: "orphan", offsetOf: "missing", years: 1 },
        ],
      }),
    );

    expect(projection.moments).toEqual([
      { id: "retire", year: 2030 },
      { id: "pension-starts", year: 2031 },
      { id: "nested", year: null },
      { id: "orphan", year: null },
    ]);
  });
});

describe("Empty Streams", () => {
  test("the Survivor Benefit is an Empty Stream when the survivor dies first (use case 17)", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "alice-dies", year: 2031 },
          { id: "bob-dies", year: 2033 },
          {
            id: "first-dies",
            rule: "earliest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
        ],
        streams: [
          income({
            id: "alice-social-security",
            amountPerYear: 100,
            start: at(2030),
            stop: { kind: "moment", momentId: "first-dies", inclusive: true },
          }),
          income({
            id: "bob-social-security",
            amountPerYear: 200,
            start: at(2030),
            stop: { kind: "moment", momentId: "bob-dies", inclusive: true },
          }),
          income({
            id: "alice-survivor-benefit",
            amountPerYear: 200,
            start: { kind: "moment", momentId: "bob-dies", inclusive: true },
            stop: { kind: "moment", momentId: "alice-dies", inclusive: true },
          }),
        ],
      }),
    );

    expect(projection.streams[2]).toMatchObject({
      spanInTimeline: null,
      yearlyAmounts: [0, 0, 0, 0, 0],
    });
    expect(projection.yearly.map((y) => y.balance)).toEqual([
      300, 600, 800, 1000, 1000,
    ]);
  });

  test("when both Persons die in the same Year, the Streams between the two deaths are Empty Streams and no Year counts twice (use case 22)", () => {
    const projection = projectScenario(
      scenario({
        startingBalance: 1000,
        moments: [
          { id: "alice-dies", year: 2032 },
          { id: "bob-dies", year: 2032 },
          {
            id: "first-dies",
            rule: "earliest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
          {
            id: "last-dies",
            rule: "latest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
        ],
        streams: [
          income({
            id: "together",
            direction: "expense",
            amountPerYear: 100,
            start: at(2030),
            stop: { kind: "moment", momentId: "first-dies", inclusive: true },
          }),
          income({
            id: "solo-living",
            direction: "expense",
            amountPerYear: 60,
            start: {
              kind: "moment",
              momentId: "first-dies",
              inclusive: false,
            },
            stop: { kind: "moment", momentId: "last-dies", inclusive: true },
          }),
          income({
            id: "alice-survivor-benefit",
            amountPerYear: 50,
            start: {
              kind: "moment",
              momentId: "first-dies",
              inclusive: false,
            },
            stop: { kind: "moment", momentId: "alice-dies", inclusive: true },
          }),
        ],
      }),
    );

    const [, soloLiving, survivorBenefit] = projection.streams;
    for (const emptyStream of [soloLiving, survivorBenefit]) {
      expect(emptyStream).toMatchObject({
        spanInTimeline: null,
        yearlyAmounts: [0, 0, 0, 0, 0],
      });
    }
    expect(projection.yearly.map((y) => y.balance)).toEqual([
      900, 800, 700, 700, 700,
    ]);
  });
});

describe("Inclusive and Exclusive Anchors", () => {
  test.each([
    {
      anchors: "at 2031 through 2033",
      start: at(2031),
      stop: at(2033),
      covered: [0, 100, 100, 100, 0],
    },
    {
      anchors: "after 2031 through 2033",
      start: exclusive(2031),
      stop: at(2033),
      covered: [0, 0, 100, 100, 0],
    },
    {
      anchors: "at 2031 until 2033",
      start: at(2031),
      stop: exclusive(2033),
      covered: [0, 100, 100, 0, 0],
    },
    {
      anchors: "after 2031 until 2033",
      start: exclusive(2031),
      stop: exclusive(2033),
      covered: [0, 0, 100, 0, 0],
    },
    {
      anchors: "after 2031 until 2032",
      start: exclusive(2031),
      stop: exclusive(2032),
      covered: [0, 0, 0, 0, 0],
    },
  ])(
    "a Stream $anchors covers the Years its Anchors resolve to",
    ({ start, stop, covered }) => {
      const projection = projectScenario(
        scenario({ streams: [income({ start, stop })] }),
      );

      expect(projection.streams[0].yearlyAmounts).toEqual(covered);
    },
  );

  test("a Length of 3 after an Exclusive start in 2030 covers 2031 to 2033", () => {
    const projection = projectScenario(
      scenario({
        streams: [
          income({
            start: exclusive(2030),
            stop: { kind: "length", years: 3 },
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

  test("a Length of 2 until an Exclusive stop in 2034 covers 2032 to 2033", () => {
    const projection = projectScenario(
      scenario({
        streams: [
          income({
            start: { kind: "length", years: 2 },
            stop: exclusive(2034),
          }),
        ],
      }),
    );

    expect(projection.streams[0]).toMatchObject({
      firstYear: 2032,
      lastYear: 2033,
      yearlyAmounts: [0, 0, 100, 100, 0],
    });
  });

  test("a loan repaid for 7 Years from 2025 covers 2025 to 2031, not 2032 (use case 16)", () => {
    const projection = projectScenario(
      scenario({
        firstYear: 2024,
        lastYear: 2033,
        moments: [{ id: "sell-rental-house", year: 2025 }],
        streams: [
          income({
            id: "rental-house-loan",
            start: {
              kind: "moment",
              momentId: "sell-rental-house",
              inclusive: true,
            },
            stop: { kind: "length", years: 7 },
          }),
        ],
      }),
    );

    expect(projection.streams[0]).toMatchObject({
      firstYear: 2025,
      lastYear: 2031,
      yearlyAmounts: [0, 100, 100, 100, 100, 100, 100, 100, 0, 0],
    });
  });

  test("the Year of moving into the duplex counts once, as Duplex living (use case 5)", () => {
    const moveIntoDuplex = {
      kind: "moment",
      momentId: "move-into-duplex",
    } as const;
    const projection = projectScenario(
      scenario({
        moments: [{ id: "move-into-duplex", year: 2031 }],
        streams: [
          income({
            id: "duplex-living",
            direction: "expense",
            amountPerYear: 40,
            start: { ...moveIntoDuplex, inclusive: true },
            stop: at(2034),
          }),
          income({
            id: "current-living",
            direction: "expense",
            amountPerYear: 100,
            start: at(2030),
            stop: { ...moveIntoDuplex, inclusive: false },
          }),
        ],
      }),
    );

    const [duplexLiving, currentLiving] = projection.streams;
    expect(currentLiving.yearlyAmounts).toEqual([100, 0, 0, 0, 0]);
    expect(duplexLiving.yearlyAmounts).toEqual([0, 40, 40, 40, 40]);
    expect(projection.yearly.map((y) => y.expense)).toEqual([
      100, 40, 40, 40, 40,
    ]);
  });

  test("the Year of the first death counts once, as Together (use case 11)", () => {
    const projection = projectScenario(
      scenario({
        moments: [
          { id: "alice-dies", year: 2031 },
          { id: "bob-dies", year: 2033 },
          {
            id: "first-dies",
            rule: "earliest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
          {
            id: "last-dies",
            rule: "latest",
            sourceIds: ["alice-dies", "bob-dies"],
          },
        ],
        streams: [
          income({
            id: "together",
            direction: "expense",
            amountPerYear: 100,
            start: at(2030),
            stop: { kind: "moment", momentId: "first-dies", inclusive: true },
          }),
          income({
            id: "solo-living",
            direction: "expense",
            amountPerYear: 75,
            start: { kind: "moment", momentId: "first-dies", inclusive: false },
            stop: { kind: "moment", momentId: "last-dies", inclusive: true },
          }),
        ],
      }),
    );

    const [together, soloLiving] = projection.streams;
    expect(together.yearlyAmounts).toEqual([100, 100, 0, 0, 0]);
    expect(soloLiving.yearlyAmounts).toEqual([0, 0, 75, 75, 0]);
  });
});
