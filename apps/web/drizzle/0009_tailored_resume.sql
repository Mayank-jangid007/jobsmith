ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeData" text;
--> statement-breakpoint
ALTER TABLE "application_run" ADD COLUMN IF NOT EXISTS "tailoredResumeFileName" text;
