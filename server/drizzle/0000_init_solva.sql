CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "full_name" text DEFAULT '' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sessions_token_hash" ON "sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "idx_sessions_expires_at" ON "sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL CHECK (char_length(trim("name")) BETWEEN 1 AND 80),
  "color" text DEFAULT '#64748B' NOT NULL,
  "icon" text DEFAULT 'folder' NOT NULL,
  "is_archived" boolean DEFAULT false NOT NULL,
  "position" double precision DEFAULT 1000 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_projects_user_active" ON "projects" ("user_id", "is_archived", "position");

CREATE TABLE IF NOT EXISTS "sections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "name" text NOT NULL CHECK (char_length(trim("name")) BETWEEN 1 AND 80),
  "position" double precision DEFAULT 1000 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sections_project" ON "sections" ("project_id", "position");

CREATE TABLE IF NOT EXISTS "tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "project_id" uuid REFERENCES "projects"("id") ON DELETE CASCADE,
  "section_id" uuid REFERENCES "sections"("id") ON DELETE SET NULL,
  "title" text NOT NULL CHECK (char_length(trim("title")) BETWEEN 1 AND 200),
  "description" text DEFAULT '' NOT NULL,
  "due_date" date,
  "priority" smallint DEFAULT 4 NOT NULL CHECK ("priority" BETWEEN 1 AND 4),
  "is_completed" boolean DEFAULT false NOT NULL,
  "completed_at" timestamptz,
  "position" double precision DEFAULT 1000 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_tasks_user_inbox"
  ON "tasks" ("user_id", "is_completed", "position")
  WHERE "project_id" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_tasks_user_due"
  ON "tasks" ("user_id", "is_completed", "due_date")
  WHERE "due_date" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_tasks_user_project"
  ON "tasks" ("user_id", "project_id", "section_id", "is_completed", "position");

CREATE INDEX IF NOT EXISTS "idx_tasks_user_completed"
  ON "tasks" ("user_id", "completed_at")
  WHERE "is_completed" = true;
