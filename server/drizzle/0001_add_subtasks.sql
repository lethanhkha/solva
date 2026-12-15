ALTER TABLE "tasks"
  ADD COLUMN IF NOT EXISTS "parent_task_id" uuid REFERENCES "tasks"("id") ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_no_self_parent'
  ) THEN
    ALTER TABLE "tasks"
      ADD CONSTRAINT "chk_tasks_no_self_parent"
      CHECK ("parent_task_id" IS NULL OR "parent_task_id" <> "id");
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_tasks_parent"
  ON "tasks" ("user_id", "parent_task_id", "position")
  WHERE "parent_task_id" IS NOT NULL;
