ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "activity" jsonb NOT NULL DEFAULT '[]'::jsonb;
