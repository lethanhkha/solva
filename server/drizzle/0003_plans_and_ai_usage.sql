ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "plan" text NOT NULL DEFAULT 'free';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_plan'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "chk_users_plan" CHECK ("plan" IN ('free', 'pro', 'max'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "model" text NOT NULL DEFAULT '',
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_ai_usage_user_created"
  ON "ai_usage_logs" ("user_id", "created_at" DESC);
