ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "recurrence_rule" text;

ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "recurrence_interval" smallint NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_recurrence_rule'
  ) THEN
    ALTER TABLE "tasks"
      ADD CONSTRAINT "chk_tasks_recurrence_rule"
      CHECK ("recurrence_rule" IS NULL OR "recurrence_rule" IN ('daily', 'weekdays', 'weekly', 'monthly'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_recurrence_interval'
  ) THEN
    ALTER TABLE "tasks"
      ADD CONSTRAINT "chk_tasks_recurrence_interval"
      CHECK ("recurrence_interval" BETWEEN 1 AND 30);
  END IF;
END $$;
