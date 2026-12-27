-- Upgrade an existing database created from the original Round 2 schema.
-- Back up the database first. Run once with psql -v ON_ERROR_STOP=1.
BEGIN;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "currentCycle" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Ball" ADD COLUMN IF NOT EXISTS "cycle" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Prediction" ADD COLUMN IF NOT EXISTS "cycle" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS "Prediction_userId_matchId_cycle_innings_over_key"
  ON "Prediction" ("userId", "matchId", "cycle", "innings", "over");
DROP INDEX IF EXISTS "Prediction_userId_matchId_innings_over_key";
COMMIT;
