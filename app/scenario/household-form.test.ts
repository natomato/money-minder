import {
  parseNewPerson,
  parsePerson,
  parseScenarioDetails,
} from "./household-form";

const validScenario = {
  name: "Retire Early",
  startingBalance: "50000",
};

describe("a Scenario's name and Starting Balance", () => {
  test("are accepted when the name is given", () => {
    expect(parseScenarioDetails(validScenario)).toEqual({
      ok: true,
      value: { name: "Retire Early", startingBalance: 50000 },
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

describe("a new Person", () => {
  test("is accepted with a name, a birth year and the Year of their death Moment", () => {
    expect(
      parseNewPerson({ name: "Alice", birthYear: "1960", deathYear: "2050" }),
    ).toEqual({
      ok: true,
      value: { name: "Alice", birthYear: 1960, deathYear: 2050 },
    });
  });

  test("needs a whole death Year, not before their birth year", () => {
    expect(
      parseNewPerson({ name: "Alice", birthYear: "1960", deathYear: "" }),
    ).toEqual({
      ok: false,
      errors: { deathYear: "Death Year must be a Year between 1900 and 2200" },
    });
    expect(
      parseNewPerson({ name: "Alice", birthYear: "1960", deathYear: "1959" }),
    ).toEqual({
      ok: false,
      errors: { deathYear: "Death Year can't be before the birth year" },
    });
  });
});
