-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Moment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "year" INTEGER,
    "rule" TEXT,
    "createdForStream" BOOLEAN NOT NULL DEFAULT false,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Moment_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Moment" ("color", "createdAt", "id", "name", "rule", "scenarioId", "updatedAt", "year") SELECT "color", "createdAt", "id", "name", "rule", "scenarioId", "updatedAt", "year" FROM "Moment";
DROP TABLE "Moment";
ALTER TABLE "new_Moment" RENAME TO "Moment";
-- Each Year Anchor becomes a Simple Moment created for its Stream, named
-- after the Stream and the side, in the Stream's color. Existing Moments
-- (above) are created by the user (createdForStream false).
INSERT INTO "Moment" ("id", "name", "color", "year", "rule", "createdForStream", "scenarioId", "createdAt", "updatedAt")
SELECT "id" || '-starts', "name" || ' starts', "color", "startYear", NULL, true, "scenarioId", "createdAt", "updatedAt"
FROM "Stream" WHERE "startKind" = 'year' AND "startYear" IS NOT NULL;
INSERT INTO "Moment" ("id", "name", "color", "year", "rule", "createdForStream", "scenarioId", "createdAt", "updatedAt")
SELECT "id" || '-stops', "name" || ' stops', "color", "stopYear", NULL, true, "scenarioId", "createdAt", "updatedAt"
FROM "Stream" WHERE "stopKind" = 'year' AND "stopYear" IS NOT NULL;
UPDATE "Stream" SET "startKind" = 'moment', "startMomentId" = "id" || '-starts'
WHERE "startKind" = 'year' AND "startYear" IS NOT NULL;
UPDATE "Stream" SET "stopKind" = 'moment', "stopMomentId" = "id" || '-stops'
WHERE "stopKind" = 'year' AND "stopYear" IS NOT NULL;
CREATE TABLE "new_Stream" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amountPerYear" INTEGER NOT NULL,
    "startKind" TEXT NOT NULL,
    "startMomentId" TEXT,
    "startLength" INTEGER,
    "stopKind" TEXT NOT NULL,
    "stopMomentId" TEXT,
    "stopLength" INTEGER,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Stream_startMomentId_fkey" FOREIGN KEY ("startMomentId") REFERENCES "Moment" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Stream_stopMomentId_fkey" FOREIGN KEY ("stopMomentId") REFERENCES "Moment" ("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "Stream_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Stream" ("amountPerYear", "color", "createdAt", "direction", "id", "name", "scenarioId", "startKind", "startLength", "startMomentId", "stopKind", "stopLength", "stopMomentId", "updatedAt") SELECT "amountPerYear", "color", "createdAt", "direction", "id", "name", "scenarioId", "startKind", "startLength", "startMomentId", "stopKind", "stopLength", "stopMomentId", "updatedAt" FROM "Stream";
DROP TABLE "Stream";
ALTER TABLE "new_Stream" RENAME TO "Stream";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

