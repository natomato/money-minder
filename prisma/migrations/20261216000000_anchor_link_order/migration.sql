-- Each Anchor stores when it was linked to its Moment, as its place in the
-- order the Scenario's Anchors were linked. Existing Anchors keep the order
-- the default for a new Anchor used until now: Streams in the order they
-- were added, each Stream's start before its stop.

-- AlterTable
ALTER TABLE "Stream" ADD COLUMN "startLinkOrder" INTEGER;
ALTER TABLE "Stream" ADD COLUMN "stopLinkOrder" INTEGER;

UPDATE "Stream"
SET
  "startLinkOrder" = CASE WHEN "startKind" = 'moment' THEN (
    SELECT 2 * COUNT(*) - 1 FROM "Stream" AS "earlier"
    WHERE "earlier"."scenarioId" = "Stream"."scenarioId"
      AND ("earlier"."createdAt" < "Stream"."createdAt"
        OR ("earlier"."createdAt" = "Stream"."createdAt" AND "earlier"."id" <= "Stream"."id"))
  ) END,
  "stopLinkOrder" = CASE WHEN "stopKind" = 'moment' THEN (
    SELECT 2 * COUNT(*) FROM "Stream" AS "earlier"
    WHERE "earlier"."scenarioId" = "Stream"."scenarioId"
      AND ("earlier"."createdAt" < "Stream"."createdAt"
        OR ("earlier"."createdAt" = "Stream"."createdAt" AND "earlier"."id" <= "Stream"."id"))
  ) END;
