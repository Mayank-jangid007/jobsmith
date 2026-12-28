-- Match only the two historical UTF-8 product IDs, including installations
-- that already ran 0004. Leave unknown IDs, payment state and expiry intact.
UPDATE "subscription" SET "plan" = 'paid'
WHERE encode(convert_to("plan", 'UTF8'), 'hex') IN ('6261736963', '616476616e6365');
