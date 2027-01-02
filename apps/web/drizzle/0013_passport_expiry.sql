-- Passport expiry profile home (2 Jan 2027): Have Passport reveals a
-- Passport Expiry Date field on Zoho; without a profile fact the
-- agent had to ask it as an unclear question.
ALTER TABLE "profile" ADD COLUMN IF NOT EXISTS "passportExpiry" text;
