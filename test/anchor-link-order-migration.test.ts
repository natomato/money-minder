// @vitest-environment node
// The migration that stores when each Anchor was linked: Anchors stored
// before it keep the order the default for a new Anchor used until then,
// Streams in the order they were added, each start before its stop.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { PrismaClient } from "@prisma/client";

import { STREAM_ORDER, toEditableStream } from "~/models/stored-scenario";
import { defaultInclusive } from "~/scenario/edits";

const MIGRATIONS = join(__dirname, "..", "prisma", "migrations");
const MIGRATION = "20261216000000_anchor_link_order";

function migrationSql(name: string) {
  return readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
}

let dir: string;
let prisma: PrismaClient | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "anchor-link-order-"));
});

afterEach(async () => {
  await prisma?.$disconnect();
  prisma = undefined;
  rmSync(dir, { recursive: true, force: true });
});

test("Anchors stored before link order was kept count as linked in the order their Streams were added, start before stop", async () => {
  const file = join(dir, "data.db");
  const db = new DatabaseSync(file);
  const migrations = readdirSync(MIGRATIONS)
    .filter((name) => /^\d/.test(name))
    .sort();
  for (const name of migrations.filter((name) => name < MIGRATION)) {
    db.exec(migrationSql(name));
  }

  // Salary, added first, runs through "Retire"; Pension, added second, is
  // at "Retire". Their ids sort the other way round, so only the order they
  // were added in puts Salary's stop first.
  const now = Date.now();
  db.exec(`
    INSERT INTO "User" (id, email, createdAt, updatedAt)
      VALUES ('u', 'u@example.com', ${now}, ${now});
    INSERT INTO "Scenario" (id, name, startingBalance, ownerId, createdAt, updatedAt)
      VALUES ('s', 'Retirement', 0, 'u', ${now}, ${now});
    INSERT INTO "Moment" (id, name, color, year, scenarioId, createdAt, updatedAt)
      VALUES ('retire', 'Retire', 'RED', 2040, 's', ${now}, ${now});
  `);
  const insertStream = db.prepare(`
    INSERT INTO "Stream" (id, name, color, direction, amountPerYear,
      startKind, startMomentId, startLength, stopKind, stopMomentId, stopLength,
      scenarioId, createdAt, updatedAt)
    VALUES (?, ?, 'GREEN', 'income', 1000, ?, ?, ?, ?, ?, ?, 's', ?, ?)`);
  // prettier-ignore
  insertStream.run("z-salary", "Salary", "length", null, 10, "moment", "retire", null, now, now);
  // prettier-ignore
  insertStream.run("a-pension", "Pension", "moment", "retire", null, "length", null, 10, now + 1, now + 1);

  for (const name of migrations.filter((name) => name >= MIGRATION)) {
    db.exec(migrationSql(name));
  }
  db.close();

  prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
  const streams = (
    await prisma.stream.findMany({
      where: { scenarioId: "s" },
      orderBy: STREAM_ORDER,
    })
  ).map(toEditableStream);

  // Salary's stop linked to "Retire" first: a new stop runs through it, and
  // a new start is after it.
  expect(defaultInclusive({ streams }, undefined, "stop", "retire")).toBe(true);
  expect(defaultInclusive({ streams }, undefined, "start", "retire")).toBe(
    false,
  );
  // Even listed in the other order, which a Stream's link order overrides.
  const reversed = [...streams].reverse();
  expect(
    defaultInclusive({ streams: reversed }, undefined, "start", "retire"),
  ).toBe(false);
});
