ALTER TABLE "sessions"
  ADD COLUMN IF NOT EXISTS "user_agent" text NOT NULL DEFAULT '';

ALTER TABLE "sessions"
  ADD COLUMN IF NOT EXISTS "last_active_at" timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_password_reset_tokens_hash"
  ON "password_reset_tokens" ("token_hash");

CREATE INDEX IF NOT EXISTS "idx_password_reset_tokens_user"
  ON "password_reset_tokens" ("user_id", "expires_at");
