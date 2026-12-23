ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeData" text;
--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "resumeMediaType" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL UNIQUE REFERENCES "user"("id") ON DELETE cascade,
  "plan" text NOT NULL DEFAULT 'basic',
  "status" text NOT NULL DEFAULT 'inactive',
  "provider" text NOT NULL DEFAULT 'razorpay',
  "providerCustomerId" text,
  "providerSubscriptionId" text,
  "currentPeriodEnd" timestamp,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "billing_order" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "providerOrderId" text NOT NULL UNIQUE,
  "providerPaymentId" text,
  "amountPaise" integer NOT NULL,
  "currency" text NOT NULL DEFAULT 'INR',
  "status" text NOT NULL DEFAULT 'created',
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job" (
  "id" text PRIMARY KEY NOT NULL,
  "source" text NOT NULL, "externalId" text NOT NULL, "slug" text NOT NULL,
  "company" text NOT NULL, "title" text NOT NULL, "location" text NOT NULL,
  "remote" boolean NOT NULL DEFAULT false, "postedAt" text,
  "applyUrl" text NOT NULL, "linkType" text,
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "description" text NOT NULL DEFAULT '',
  "active" boolean NOT NULL DEFAULT true,
  "firstSeenAt" timestamp DEFAULT now(), "lastSeenAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_active_posted_idx" ON "job" ("active", "postedAt");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "application_run" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "jobKey" text NOT NULL, "jobId" text NOT NULL, "source" text NOT NULL, "slug" text NOT NULL,
  "externalId" text NOT NULL, "company" text NOT NULL, "title" text NOT NULL,
  "location" text NOT NULL, "applyUrl" text NOT NULL,
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'queued',
  "stopReason" text, "pendingQuestion" text, "proof" jsonb,
  "claimedBy" text, "claimedAt" timestamp, "submittedAt" timestamp,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "application_run_user_job_unique" ON "application_run" ("userId", "jobKey");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "application_run_status_created_idx" ON "application_run" ("status", "createdAt");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "saved_answer" (
  "id" text PRIMARY KEY NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "question" text NOT NULL, "value" text NOT NULL,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "saved_answer_user_question_unique" ON "saved_answer" ("userId", "question");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "refresh_run" (
  "id" text PRIMARY KEY NOT NULL,
  "source" text NOT NULL, "status" text NOT NULL,
  "returned" integer NOT NULL DEFAULT 0, "eligible" integer NOT NULL DEFAULT 0,
  "stored" integer NOT NULL DEFAULT 0, "detail" text,
  "createdAt" timestamp DEFAULT now()
);
