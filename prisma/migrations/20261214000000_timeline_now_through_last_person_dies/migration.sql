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
    "timeline" TEXT,
    "deathOfId" TEXT,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Moment_deathOfId_fkey" FOREIGN KEY ("deathOfId") REFERENCES "Person" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Moment_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Moment" ("color", "createdAt", "createdForStream", "id", "name", "rule", "scenarioId", "updatedAt", "year") SELECT "color", "createdAt", "createdForStream", "id", "name", "rule", "scenarioId", "updatedAt", "year" FROM "Moment";
DROP TABLE "Moment";
ALTER TABLE "new_Moment" RENAME TO "Moment";
CREATE UNIQUE INDEX "Moment_deathOfId_key" ON "Moment"("deathOfId");
-- A Scenario with no Persons gets one, so its timeline has a death to run
-- through: "Person", who turns 90 in the Scenario's last Year.
INSERT INTO "Person" ("id", "name", "birthYear", "scenarioId", "createdAt", "updatedAt")
SELECT "id" || '-person', 'Person', "lastYear" - 90, "id", "createdAt", "updatedAt"
FROM "Scenario" s
WHERE NOT EXISTS (SELECT 1 FROM "Person" p WHERE p."scenarioId" = s."id");
-- Each Scenario's first Year becomes "Now".
INSERT INTO "Moment" ("id", "name", "color", "year", "rule", "createdForStream", "timeline", "deathOfId", "scenarioId", "createdAt", "updatedAt")
SELECT "id" || '-now', 'Now', 'DEFAULT', "firstYear", NULL, false, 'now', NULL, "id", "createdAt", "updatedAt"
FROM "Scenario";
-- Each Person gets a death Moment in the Scenario's last Year...
INSERT INTO "Moment" ("id", "name", "color", "year", "rule", "createdForStream", "timeline", "deathOfId", "scenarioId", "createdAt", "updatedAt")
SELECT p."id" || '-dies', p."name" || ' dies', 'DEFAULT', s."lastYear", NULL, false, NULL, p."id", s."id", p."createdAt", p."updatedAt"
FROM "Person" p JOIN "Scenario" s ON s."id" = p."scenarioId";
-- ...so "Last Person dies", the latest of them, is the old last Year.
INSERT INTO "Moment" ("id", "name", "color", "year", "rule", "createdForStream", "timeline", "deathOfId", "scenarioId", "createdAt", "updatedAt")
SELECT "id" || '-last-person-dies', 'Last Person dies', 'DEFAULT', NULL, 'latest', false, 'lastPersonDies', NULL, "id", "createdAt", "updatedAt"
FROM "Scenario";
INSERT INTO "MomentSource" ("calculatedMomentId", "sourceMomentId")
SELECT p."scenarioId" || '-last-person-dies', p."id" || '-dies'
FROM "Person" p;
CREATE TABLE "new_Scenario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "startingBalance" INTEGER NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "ownerId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Scenario_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Scenario" ("createdAt", "id", "name", "ownerId", "shared", "startingBalance", "updatedAt") SELECT "createdAt", "id", "name", "ownerId", "shared", "startingBalance", "updatedAt" FROM "Scenario";
DROP TABLE "Scenario";
ALTER TABLE "new_Scenario" RENAME TO "Scenario";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

