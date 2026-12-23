CREATE TABLE IF NOT EXISTS "tracker_entry" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "jobId" text NOT NULL, "status" text NOT NULL,
  "company" text, "title" text, "applyUrl" text,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tracker_entry_user_job_unique" ON "tracker_entry" ("userId", "jobId");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "digest_preference" (
  "userId" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "enabled" boolean NOT NULL DEFAULT true,
  "lastSentAt" timestamp, "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "digest_log" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "status" text NOT NULL, "jobCount" integer NOT NULL DEFAULT 0, "detail" text,
  "createdAt" timestamp DEFAULT now()
);
