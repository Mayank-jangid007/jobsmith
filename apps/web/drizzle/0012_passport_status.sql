-- Passport status profile home (1 Jan 2027): Zoho Passport Status
-- kept asking because the fact had nowhere to live in profile.
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "passportStatus" text;
