// @vitest-environment node
// The migration that turns Year Anchors into Moments created for their
// Stream, and the migrations after it: a Scenario stored the old way keeps
// its Balance in every Year.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { PrismaClient } from "@prisma/client";

import { SCENARIO_INCLUDE, toScenarioInput } from "~/models/stored-scenario";
import { projectScenario } from "~/scenario/projection";

const MIGRATIONS = join(__dirname, "..", "prisma", "migrations");
const MIGRATION = "20261213040000_year_anchors_become_moments";

function migrationSql(name: string) {
  return readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
}

let dir: string;
let prisma: PrismaClient | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "year-anchors-"));
});

afterEach(async () => {
  await prisma?.$disconnect();
  prisma = undefined;
  rmSync(dir, { recursive: true, force: true });
});

test("a Scenario stored with Year Anchors has the same Balance in every Year after migrating", async () => {
  const file = join(dir, "data.db");
  const db = new DatabaseSync(file);
  const migrations = readdirSync(MIGRATIONS)
    .filter((name) => /^\d/.test(name))
    .sort();
  for (const name of migrations.filter((name) => name < MIGRATION)) {
    db.exec(migrationSql(name));
  }

  // 2024 to 2033, a Starting Balance of 10,000, and the Moment "Retire"
  // (2027), with Streams anchored to Years every way the old model allowed.
  const now = Date.now();
  db.exec(`
    INSERT INTO "User" (id, email, createdAt, updatedAt)
      VALUES ('u', 'u@example.com', ${now}, ${now});
    INSERT INTO "Scenario" (id, name, firstYear, lastYear, startingBalance, ownerId, createdAt, updatedAt)
      VALUES ('s', 'Retirement', 2024, 2033, 10000, 'u', ${now}, ${now});
    INSERT INTO "Moment" (id, name, color, year, scenarioId, createdAt, updatedAt)
      VALUES ('retire', 'Retire', 'RED', 2027, 's', ${now}, ${now});
  `);
  const insertStream = db.prepare(`
    INSERT INTO "Stream" (id, name, color, direction, amountPerYear,
      startKind, startYear, startMomentId, startLength,
      stopKind, stopYear, stopMomentId, stopLength,
      scenarioId, createdAt, updatedAt)
    VALUES (?, ?, 'GREEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 's', ${now}, ${now})`);
  // prettier-ignore
  const streams: [string, string, number, ...(string | number | null)[]][] = [
    // 2024 through "Retire" (2027).
    ["salary", "income", 30000, "year", 2024, null, null, "moment", null, "retire", null],
    // "Retire" (2027) through 2031.
    ["pension", "income", 10000, "moment", null, "retire", null, "year", 2031, null, null],
    // 2025 for 3 Years: 2025 to 2027.
    ["rent", "expense", 25000, "year", 2025, null, null, "length", null, null, 3],
    // Stops before it starts: adds nothing.
    ["old-lease", "expense", 5000, "year", 2030, null, null, "year", 2026, null, null],
    // The last 3 Years through 2033: 2031 to 2033.
    ["care", "expense", 12000, "length", null, null, 3, "year", 2033, null, null],
    // One Year: 2029.
    ["land-sale", "income", 50000, "year", 2029, null, null, "year", 2029, null, null],
  ];
  for (const [id, direction, amount, ...ends] of streams) {
    insertStream.run(id, id, direction, amount, ...ends);
  }

  for (const name of migrations.filter((name) => name >= MIGRATION)) {
    db.exec(migrationSql(name));
  }
  db.close();

  prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
  const record = await prisma.scenario.findUniqueOrThrow({
    where: { id: "s" },
    include: SCENARIO_INCLUDE,
  });
  const balances = projectScenario(toScenarioInput(record)).yearly.map(
    ({ year, balance }) => [year, balance],
  );

  expect(balances).toEqual([
    [2024, 40000],
    [2025, 45000],
    [2026, 50000],
    [2027, 65000],
    [2028, 75000],
    [2029, 135000],
    [2030, 145000],
    [2031, 143000],
    [2032, 131000],
    [2033, 119000],
  ]);
  // Leaving out the timeline's Moments, which a later migration adds.
  const moments = record.moments
    .filter((moment) => !moment.timeline && !moment.deathOfId)
    .map(({ name, year, createdForStream }) => ({
      name,
      year,
      createdForStream,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  expect(moments).toEqual([
    { name: "care stops", year: 2033, createdForStream: true },
    { name: "land-sale starts", year: 2029, createdForStream: true },
    { name: "land-sale stops", year: 2029, createdForStream: true },
    { name: "old-lease starts", year: 2030, createdForStream: true },
    { name: "old-lease stops", year: 2026, createdForStream: true },
    { name: "pension stops", year: 2031, createdForStream: true },
    { name: "rent starts", year: 2025, createdForStream: true },
    { name: "Retire", year: 2027, createdForStream: false },
    { name: "salary starts", year: 2024, createdForStream: true },
  ]);
  // Every Anchor is Inclusive: each start is at its Moment, each stop
  // through it.
  const anchors = record.streams.flatMap((stream) => [
    ...(stream.startKind === "moment" ? [stream.startInclusive] : []),
    ...(stream.stopKind === "moment" ? [stream.stopInclusive] : []),
  ]);
  expect(anchors).toHaveLength(10);
  expect(anchors.every((inclusive) => inclusive)).toBe(true);
});
