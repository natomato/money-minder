import { parsePerson, parseScenarioDetails } from "./household-form";

const validScenario = {
  name: "Retire Early",
  firstYear: "2025",
  lastYear: "2060",
  startingBalance: "50000",
};

describe("a Scenario's name, timeline and Starting Balance", () => {
  test("are accepted when the name is given and the timeline runs forwards", () => {
    expect(parseScenarioDetails(validScenario)).toEqual({
      ok: true,
      value: {
        name: "Retire Early",
        firstYear: 2025,
        lastYear: 2060,
        startingBalance: 50000,
      },
    });
  });

  test("a name is trimmed, and a blank name is rejected", () => {
    expect(
      parseScenarioDetails({ ...validScenario, name: "  Lose Pension " }),
    ).toMatchObject({ ok: true, value: { name: "Lose Pension" } });
    expect(parseScenarioDetails({ ...validScenario, name: "   " })).toEqual({
      ok: false,
      errors: { name: "Name is required" },
    });
  });

  test("a timeline of one Year is accepted", () => {
    expect(
      parseScenarioDetails({
        ...validScenario,
        firstYear: "2030",
        lastYear: "2030",
      }),
    ).toMatchObject({ ok: true });
  });

  test("a last Year before the first Year is rejected", () => {
    expect(
      parseScenarioDetails({
        ...validScenario,
        firstYear: "2030",
        lastYear: "2029",
      }),
    ).toEqual({
      ok: false,
      errors: { lastYear: "Last Year can't be before First Year" },
    });
  });

  test("Years must be whole Years within a sensible range", () => {
    expect(
      parseScenarioDetails({
        ...validScenario,
        firstYear: "20x5",
        lastYear: "3000",
      }),
    ).toEqual({
      ok: false,
      errors: {
        firstYear: "First Year must be a Year between 1900 and 2200",
        lastYear: "Last Year must be a Year between 1900 and 2200",
      },
    });
  });

  test("a Starting Balance may be negative but must be whole dollars", () => {
    expect(
      parseScenarioDetails({ ...validScenario, startingBalance: "-2500" }),
    ).toMatchObject({ ok: true, value: { startingBalance: -2500 } });
    expect(
      parseScenarioDetails({ ...validScenario, startingBalance: "12.50" }),
    ).toEqual({
      ok: false,
      errors: {
        startingBalance: "Starting Balance must be a whole number of dollars",
      },
    });
  });

  test("missing fields are each reported", () => {
    expect(parseScenarioDetails({})).toEqual({
      ok: false,
      errors: {
        name: "Name is required",
        firstYear: "First Year must be a Year between 1900 and 2200",
        lastYear: "Last Year must be a Year between 1900 and 2200",
        startingBalance: "Starting Balance must be a whole number of dollars",
      },
    });
  });
});

describe("a Person", () => {
  test("is accepted with a name and a birth year", () => {
    expect(parsePerson({ name: " Alice ", birthYear: "1960" })).toEqual({
      ok: true,
      value: { name: "Alice", birthYear: 1960 },
    });
  });

  test("needs a name and a whole birth year", () => {
    expect(parsePerson({ name: "", birthYear: "sixty" })).toEqual({
      ok: false,
      errors: {
        name: "Name is required",
        birthYear: "Birth year must be a Year between 1900 and 2200",
      },
    });
  });
});
