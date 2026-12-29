-- Profile storage self-heal: live Neon may be missing columns added to the
-- Drizzle schema after the profile table was first created (resumeData and
-- resumeMediaType came in 0002, which deploy does not run automatically).
CREATE TABLE IF NOT EXISTS "profile" (
  "userId" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "name" text, "headline" text, "email" text, "phone" text, "location" text,
  "yearsExperience" real,
  "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "links" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "summary" text, "education" text,
  "targetRoles" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "preferredCities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "workMode" text, "expectedCtc" text, "availability" text,
  "workAuthorization" text, "resumeFileName" text, "resumeText" text,
  "resumeData" text, "resumeMediaType" text,
  "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "profile"
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "headline" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "phone" text,
  ADD COLUMN IF NOT EXISTS "location" text,
  ADD COLUMN IF NOT EXISTS "yearsExperience" real,
  ADD COLUMN IF NOT EXISTS "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "links" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "summary" text,
  ADD COLUMN IF NOT EXISTS "education" text,
  ADD COLUMN IF NOT EXISTS "targetRoles" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "preferredCities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "workMode" text,
  ADD COLUMN IF NOT EXISTS "expectedCtc" text,
  ADD COLUMN IF NOT EXISTS "availability" text,
  ADD COLUMN IF NOT EXISTS "workAuthorization" text,
  ADD COLUMN IF NOT EXISTS "resumeFileName" text,
  ADD COLUMN IF NOT EXISTS "resumeText" text,
  ADD COLUMN IF NOT EXISTS "resumeData" text,
  ADD COLUMN IF NOT EXISTS "resumeMediaType" text,
  ADD COLUMN IF NOT EXISTS "createdAt" timestamp DEFAULT now(),
  ADD COLUMN IF NOT EXISTS "updatedAt" timestamp DEFAULT now();
