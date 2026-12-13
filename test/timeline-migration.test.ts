// @vitest-environment node
// The migration that replaces a Scenario's first and last Year with "Now"
// and "Last Person dies": a Scenario stored the old way keeps its timeline
// and its Balance in every Year.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { PrismaClient } from "@prisma/client";

import { SCENARIO_INCLUDE, toScenarioInput } from "~/models/stored-scenario";
import { projectScenario } from "~/scenario/projection";

const MIGRATIONS = join(__dirname, "..", "prisma", "migrations");
const MIGRATION = "20261214000000_timeline_now_through_last_person_dies";

function migrationSql(name: string) {
  return readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
}

let dir: string;
let prisma: PrismaClient | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "timeline-"));
});

afterEach(async () => {
  await prisma?.$disconnect();
  prisma = undefined;
  rmSync(dir, { recursive: true, force: true });
});

/** A database with every migration before this one, plus `rows` (SQL). */
function databaseBefore(rows: string) {
  const file = join(dir, "data.db");
  const db = new DatabaseSync(file);
  const earlier = readdirSync(MIGRATIONS)
    .filter((name) => /^\d/.test(name) && name < MIGRATION)
    .sort();
  for (const name of earlier) db.exec(migrationSql(name));
  db.exec(rows);
  // This migration, then every later one, so today's client can read it.
  const laterOrThis = readdirSync(MIGRATIONS)
    .filter((name) => /^\d/.test(name) && name >= MIGRATION)
    .sort();
  for (const name of laterOrThis) db.exec(migrationSql(name));
  db.close();
  prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
  return prisma;
}

const now = Date.now();

test("a Scenario stored with a first and last Year has the same timeline and Balance in every Year after migrating", async () => {
  // 2024 to 2030, two People, and Streams that run inside the timeline and
  // past either end of it.
  const db = databaseBefore(`
    INSERT INTO "User" (id, email, createdAt, updatedAt)
      VALUES ('u', 'u@example.com', ${now}, ${now});
    INSERT INTO "Scenario" (id, name, firstYear, lastYear, startingBalance, ownerId, createdAt, updatedAt)
      VALUES ('s', 'Retirement', 2024, 2030, 1000, 'u', ${now}, ${now});
    INSERT INTO "Person" (id, name, birthYear, scenarioId, createdAt, updatedAt)
      VALUES ('alice', 'Alice', 1960, 's', ${now}, ${now}),
             ('bob', 'Bob', 1962, 's', ${now}, ${now});
    INSERT INTO "Moment" (id, name, color, year, scenarioId, createdAt, updatedAt)
      VALUES ('early', 'Early', 'RED', 2020, 's', ${now}, ${now}),
             ('retire', 'Retire', 'RED', 2027, 's', ${now}, ${now}),
             ('late', 'Late', 'RED', 2035, 's', ${now}, ${now});
    INSERT INTO "Stream" (id, name, color, direction, amountPerYear,
        startKind, startMomentId, stopKind, stopMomentId, scenarioId, createdAt, updatedAt)
      VALUES ('salary', 'Salary', 'GREEN', 'income', 300, 'moment', 'early', 'moment', 'retire', 's', ${now}, ${now}),
             ('care', 'Care', 'GREEN', 'expense', 100, 'moment', 'retire', 'moment', 'late', 's', ${now}, ${now});
  `);

  const record = await db.scenario.findUniqueOrThrow({
    where: { id: "s" },
    include: SCENARIO_INCLUDE,
  });
  const balances = projectScenario(toScenarioInput(record)).yearly.map(
    ({ year, balance }) => [year, balance],
  );

  expect(balances).toEqual([
    [2024, 1300],
    [2025, 1600],
    [2026, 1900],
    [2027, 2100],
    [2028, 2000],
    [2029, 1900],
    [2030, 1800],
  ]);
  const timelineMoments = record.moments
    .filter((moment) => moment.timeline || moment.deathOfId)
    .map(({ name, year, rule, timeline, deathOfId, sources }) => ({
      name,
      year,
      rule,
      timeline,
      deathOfId,
      sourceIds: sources.map((source) => source.sourceMomentId).sort(),
    }));
  expect(timelineMoments).toEqual([
    {
      name: "Now",
      year: 2024,
      rule: null,
      timeline: "now",
      deathOfId: null,
      sourceIds: [],
    },
    {
      name: "Alice dies",
      year: 2030,
      rule: null,
      timeline: null,
      deathOfId: "alice",
      sourceIds: [],
    },
    {
      name: "Bob dies",
      year: 2030,
      rule: null,
      timeline: null,
      deathOfId: "bob",
      sourceIds: [],
    },
    {
      name: "Last Person dies",
      year: null,
      rule: "latest",
      timeline: "lastPersonDies",
      deathOfId: null,
      sourceIds: ["alice-dies", "bob-dies"],
    },
  ]);
});

test("a Scenario stored with no People gets one, dying in its last Year, so its timeline doesn't change", async () => {
  const db = databaseBefore(`
    INSERT INTO "User" (id, email, createdAt, updatedAt)
      VALUES ('u', 'u@example.com', ${now}, ${now});
    INSERT INTO "Scenario" (id, name, firstYear, lastYear, startingBalance, ownerId, createdAt, updatedAt)
      VALUES ('s', 'Nobody', 2025, 2027, 500, 'u', ${now}, ${now});
  `);

  const record = await db.scenario.findUniqueOrThrow({
    where: { id: "s" },
    include: SCENARIO_INCLUDE,
  });

  expect(record.people).toMatchObject([{ name: "Person" }]);
  expect(projectScenario(toScenarioInput(record)).years).toEqual([
    2025, 2026, 2027,
  ]);
});
