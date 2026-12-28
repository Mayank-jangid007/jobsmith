-- Existing subscription keys are normalized together in migration 0005.
ALTER TABLE "subscription" ALTER COLUMN "plan" SET DEFAULT 'paid';
