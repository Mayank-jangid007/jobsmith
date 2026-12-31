ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "priority" integer NOT NULL DEFAULT 0;
