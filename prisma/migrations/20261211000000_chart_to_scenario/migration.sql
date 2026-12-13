-- Chart becomes Scenario (GLOSSARY.md, ADR-0001). Every time-related value
-- becomes an integer Year, and a Stream's start and stop each become a kind
-- ("year", "moment" or "length") plus the value for that kind. Existing rows
-- are converted so every Stream keeps covering exactly the Years it does today.
--
-- Old DateTime columns may hold epoch milliseconds (written by Prisma) or ISO
-- text; both are read as their UTC calendar year.

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

-- CreateTable
CREATE TABLE "Scenario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "firstYear" INTEGER NOT NULL,
    "lastYear" INTEGER NOT NULL,
    "startingBalance" INTEGER NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "ownerId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Scenario_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "Scenario" ("id", "name", "firstYear", "lastYear", "startingBalance", "ownerId", "createdAt", "updatedAt")
SELECT
    "id",
    "name",
    CAST(CASE WHEN typeof("startDate") IN ('integer', 'real') THEN strftime('%Y', "startDate" / 1000, 'unixepoch') ELSE strftime('%Y', "startDate") END AS INTEGER),
    CAST(CASE WHEN typeof("stopDate") IN ('integer', 'real') THEN strftime('%Y', "stopDate" / 1000, 'unixepoch') ELSE strftime('%Y', "stopDate") END AS INTEGER),
    "savings",
    "creatorId",
    "createdAt",
    "updatedAt"
FROM "Chart";

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "birthYear" INTEGER NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Person_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables: Moment gets a color (default palette entry) and a Year.
CREATE TABLE "new_Moment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Moment_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Moment" ("id", "name", "color", "year", "scenarioId", "createdAt", "updatedAt")
SELECT
    "id",
    "name",
    'DEFAULT',
    CAST(CASE WHEN typeof("date") IN ('integer', 'real') THEN strftime('%Y', "date" / 1000, 'unixepoch') ELSE strftime('%Y', "date") END AS INTEGER),
    "chartId",
    "createdAt",
    "updatedAt"
FROM "Moment";
DROP TABLE "Moment";
ALTER TABLE "new_Moment" RENAME TO "Moment";

-- RedefineTables: Stream ends become kind + value. The old start/stop string
-- was "<Start>_to_<Stop>" with each side Date, Moment or Duration. The old
-- Duration covered one Year more than its value, so Length = Duration + 1.
-- An end that can't be read becomes a Moment end with no Moment, which the
-- projection shows as an Invalid Stream, as it did before.
-- Amounts become non-negative: some old Expenses were stored as negative
-- numbers, which counted them the wrong way; direction now gives the sign.
CREATE TABLE "new_Stream" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amountPerYear" INTEGER NOT NULL,
    "startKind" TEXT NOT NULL,
    "startYear" INTEGER,
    "startMomentId" TEXT,
    "startLength" INTEGER,
    "stopKind" TEXT NOT NULL,
    "stopYear" INTEGER,
    "stopMomentId" TEXT,
    "stopLength" INTEGER,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Stream_startMomentId_fkey" FOREIGN KEY ("startMomentId") REFERENCES "Moment" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Stream_stopMomentId_fkey" FOREIGN KEY ("stopMomentId") REFERENCES "Moment" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Stream_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Stream" (
    "id", "name", "color", "direction", "amountPerYear",
    "startKind", "startYear", "startMomentId", "startLength",
    "stopKind", "stopYear", "stopMomentId", "stopLength",
    "scenarioId", "createdAt", "updatedAt"
)
SELECT
    "id",
    "name",
    "color",
    CASE WHEN "isIncome" THEN 'income' ELSE 'expense' END,
    abs("amountPerYr"),
    CASE "oldStart" WHEN 'Date' THEN 'year' WHEN 'Duration' THEN 'length' ELSE 'moment' END,
    CASE WHEN "oldStart" = 'Date' THEN CAST(CASE WHEN typeof("startDate") IN ('integer', 'real') THEN strftime('%Y', "startDate" / 1000, 'unixepoch') ELSE strftime('%Y', "startDate") END AS INTEGER) END,
    CASE WHEN "oldStart" = 'Moment' THEN "startMomentId" END,
    CASE WHEN "oldStart" = 'Duration' THEN "setDuration" + 1 END,
    CASE "oldStop" WHEN 'Date' THEN 'year' WHEN 'Duration' THEN 'length' ELSE 'moment' END,
    CASE WHEN "oldStop" = 'Date' THEN CAST(CASE WHEN typeof("stopDate") IN ('integer', 'real') THEN strftime('%Y', "stopDate" / 1000, 'unixepoch') ELSE strftime('%Y', "stopDate") END AS INTEGER) END,
    CASE WHEN "oldStop" = 'Moment' THEN "stopMomentId" END,
    CASE WHEN "oldStop" = 'Duration' THEN "setDuration" + 1 END,
    "chartId",
    "createdAt",
    "updatedAt"
FROM (
    SELECT
        *,
        CASE WHEN instr("streamBoundary", '_to_') > 0 THEN substr("streamBoundary", 1, instr("streamBoundary", '_to_') - 1) END AS "oldStart",
        CASE WHEN instr("streamBoundary", '_to_') > 0 THEN substr("streamBoundary", instr("streamBoundary", '_to_') + 4) END AS "oldStop"
    FROM "Stream"
);
DROP TABLE "Stream";
ALTER TABLE "new_Stream" RENAME TO "Stream";

-- DropTable
DROP TABLE "Chart";

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
