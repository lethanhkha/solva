CREATE TABLE IF NOT EXISTS "focus_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE SET NULL,
  "mode" text NOT NULL DEFAULT 'focus',
  "planned_seconds" integer NOT NULL,
  "actual_seconds" integer NOT NULL,
  "status" text NOT NULL DEFAULT 'completed',
  "started_at" timestamptz NOT NULL,
  "ended_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_focus_mode" CHECK ("mode" IN ('focus', 'short_break', 'long_break')),
  CONSTRAINT "chk_focus_status" CHECK ("status" IN ('completed', 'abandoned')),
  CONSTRAINT "chk_focus_planned" CHECK ("planned_seconds" BETWEEN 60 AND 7200),
  CONSTRAINT "chk_focus_actual" CHECK ("actual_seconds" BETWEEN 60 AND 7200)
);

CREATE INDEX IF NOT EXISTS "idx_focus_sessions_user_started"
  ON "focus_sessions" ("user_id", "started_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_focus_sessions_task"
  ON "focus_sessions" ("user_id", "task_id")
  WHERE "task_id" IS NOT NULL;
