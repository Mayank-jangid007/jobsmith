CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "agent_rule" (
  "id" text PRIMARY KEY,
  "source_file" text NOT NULL,
  "section" text NOT NULL,
  "text" text NOT NULL,
  "embedding_model" text NOT NULL,
  "embedding" vector(768) NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
