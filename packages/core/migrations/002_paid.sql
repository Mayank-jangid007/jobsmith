-- Postgres only. The old users_plan_check restricts non-free values to the two former paid products.
BEGIN;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_plan_check;
UPDATE users SET plan = 'paid' WHERE plan <> 'free';
ALTER TABLE users ADD CONSTRAINT users_plan_check CHECK (plan IN ('free', 'paid'));
COMMIT;
