-- CreateTable
CREATE TABLE "MomentSource" (
    "calculatedMomentId" TEXT NOT NULL,
    "sourceMomentId" TEXT NOT NULL,

    PRIMARY KEY ("calculatedMomentId", "sourceMomentId"),
    CONSTRAINT "MomentSource_calculatedMomentId_fkey" FOREIGN KEY ("calculatedMomentId") REFERENCES "Moment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MomentSource_sourceMomentId_fkey" FOREIGN KEY ("sourceMomentId") REFERENCES "Moment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Moment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "year" INTEGER,
    "rule" TEXT,
    "scenarioId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Moment_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Moment" ("color", "createdAt", "id", "name", "scenarioId", "updatedAt", "year") SELECT "color", "createdAt", "id", "name", "scenarioId", "updatedAt", "year" FROM "Moment";
DROP TABLE "Moment";
ALTER TABLE "new_Moment" RENAME TO "Moment";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "MomentSource_sourceMomentId_idx" ON "MomentSource"("sourceMomentId");
