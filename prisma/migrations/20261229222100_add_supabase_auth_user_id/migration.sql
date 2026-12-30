-- Phase 22.8 — Stage A: Supabase Auth Identity Mapping
-- Adds nullable unique supabaseAuthUserId and makes passwordHash nullable.
-- Preserves all existing User rows, password hashes, and foreign keys.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "supabaseAuthUserId" TEXT,
  ALTER COLUMN "passwordHash" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_supabaseAuthUserId_key"
  ON "users"("supabaseAuthUserId");
