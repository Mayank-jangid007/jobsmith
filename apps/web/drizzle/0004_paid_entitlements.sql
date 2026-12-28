-- Only the previous subscription product is renamed. Never change payment status or expiry.
UPDATE "subscription" SET "plan" = 'paid' WHERE "plan" = 'basic';
--> statement-breakpoint
ALTER TABLE "subscription" ALTER COLUMN "plan" SET DEFAULT 'paid';
