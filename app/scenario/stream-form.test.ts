import { parseStreamForm } from "./stream-form";

function form(overrides: Record<string, string> = {}): FormData {
  const formData = new FormData();
  const fields: Record<string, string> = {
    name: "Salary",
    color: "SKY_BLUE",
    direction: "income",
    amount: "50000",
    amountPer: "year",
    startKind: "year",
    startYear: "2030",
    stopKind: "year",
    stopYear: "2040",
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

test("an amount entered per month is a Yearly amount 12 times as large", () => {
  const { fields } = parseStreamForm(
    form({ amount: "1000", amountPer: "month" }),
  );
  expect(fields?.amountPerYear).toBe(12000);
});

test("an amount entered per Year is stored as entered", () => {
  const { fields } = parseStreamForm(
    form({ amount: "1000", amountPer: "year" }),
  );
  expect(fields?.amountPerYear).toBe(1000);
});

test("a negative amount is refused", () => {
  const { fields, errors } = parseStreamForm(form({ amount: "-5" }));
  expect(fields).toBeUndefined();
  expect(errors?.amount).toBeDefined();
});

test("a Stream can't have a Length at both ends", () => {
  const { fields, errors } = parseStreamForm(
    form({
      startKind: "length",
      startLength: "3",
      stopKind: "length",
      stopLength: "3",
    }),
  );
  expect(fields).toBeUndefined();
  expect(errors?.stop).toBeDefined();
});

test("a Length below 1 is refused", () => {
  const { fields, errors } = parseStreamForm(
    form({ stopKind: "length", stopLength: "0" }),
  );
  expect(fields).toBeUndefined();
  expect(errors?.stop).toBeDefined();
});

test("Start and Stop each take a Year, a Moment or a Length", () => {
  const { fields } = parseStreamForm(
    form({
      startKind: "moment",
      startMoment: "bob-retires",
      startYear: "2031",
      stopKind: "length",
      stopLength: "10",
    }),
  );
  expect(fields?.start).toEqual({ kind: "moment", momentId: "bob-retires" });
  expect(fields?.stop).toEqual({ kind: "length", years: 10 });
});

test("a typed Year is kept as a typed Year, for saving to turn into a Moment", () => {
  const { fields } = parseStreamForm(form({ startYear: "2029" }));
  expect(fields?.start).toEqual({ kind: "typedYear", year: 2029 });
});

test("each Anchor is at or after for a start, and through or until for a stop", () => {
  const { fields } = parseStreamForm(
    form({
      startKind: "moment",
      startMoment: "bob-retires",
      startInclusive: "exclusive",
      stopKind: "year",
      stopYear: "2040",
      stopInclusive: "exclusive",
    }),
  );
  expect(fields?.start).toEqual({
    kind: "moment",
    momentId: "bob-retires",
    inclusive: false,
  });
  expect(fields?.stop).toEqual({
    kind: "typedYear",
    year: 2040,
    inclusive: false,
  });

  const inclusive = parseStreamForm(
    form({ startInclusive: "inclusive", stopInclusive: "inclusive" }),
  );
  expect(inclusive.fields?.start).toEqual({
    kind: "typedYear",
    year: 2030,
    inclusive: true,
  });
});
