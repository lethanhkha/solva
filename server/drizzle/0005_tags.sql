CREATE TABLE IF NOT EXISTS "tags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "color" text NOT NULL DEFAULT '#64748B',
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_tags_user_name_lower"
  ON "tags" ("user_id", lower(trim("name")));

CREATE INDEX IF NOT EXISTS "idx_tags_user"
  ON "tags" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "task_tags" (
  "task_id" uuid NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "tag_id" uuid NOT NULL REFERENCES "tags"("id") ON DELETE CASCADE,
  PRIMARY KEY ("task_id", "tag_id")
);

CREATE INDEX IF NOT EXISTS "idx_task_tags_tag"
  ON "task_tags" ("tag_id");
