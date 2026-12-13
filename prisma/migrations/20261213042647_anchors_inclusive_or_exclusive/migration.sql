-- Each Anchor is Inclusive or Exclusive. Every existing Anchor becomes
-- Inclusive (starts at, stops through), as before, so Balances don't change.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Stream" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amountPerYear" INTEGER NOT NULL,
    "startKind" TEXT NOT NULL,
    "startMomentId" TEXT,
    "startInclusive" BOOLEAN NOT NULL DEFAULT true,
    "startLength" INTEGER,
    "stopKind" TEXT NOT NULL,
    "stopMomentId" TEXT,
    "stopInclusive" BOOLEAN NOT NULL DEFAULT true,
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
