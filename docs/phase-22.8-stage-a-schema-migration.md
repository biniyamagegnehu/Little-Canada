# Phase 22.8 — Stage A: Supabase Auth Identity Mapping Schema Migration

**Date:** 2026-12-29  
**Reference:** `docs/phase-22.7.3-supabase-auth-migration-architecture.md`  
**Scope:** Stage A only — minimal Prisma schema change + migration + null-safety TypeScript guards.  
**Constraints respected:** No Supabase Auth calls, no hosted Supabase changes, no new dependencies, no env changes, no Argon2 removal, no Git operations.

---

## 1. Schema & Files Changed

- **Schema:** `prisma/schema.prisma` (`User` model only)
  - Added `supabaseAuthUserId String? @unique` (nullable, unique, no default, no new relation).
  - Changed `passwordHash String` → `passwordHash String?` (preserves all existing hashes).
- **Migration:** `prisma/migrations/20261229222100_add_supabase_auth_user_id/migration.sql`
  - `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "supabaseAuthUserId" TEXT, ALTER COLUMN "passwordHash" DROP NOT NULL;`
  - `CREATE UNIQUE INDEX IF NOT EXISTS "users_supabaseAuthUserId_key" ON "users"("supabaseAuthUserId");`
- **Minimal null-safety guards required for `tsc --noEmit` (zero behavior change):**
  - `src/features/auth/auth.ts` — reject `!user.passwordHash` in `authenticateStaffCredentials()` with the same generic `401`.
  - `src/features/account-settings/service.ts` — treat `user.passwordHash === null` as invalid current password (`401`) in both change-email and change-password flows.

---

## 2. Existing Data Preservation

- All existing `User.id` CUIDs, foreign keys (`TableSession`, `Payment`, `AuditLog`, `StaffSession`, `PasswordResetToken`), and existing `passwordHash` values are completely preserved.
- Existing staff rows remain valid with `supabaseAuthUserId = NULL`.
- No previously applied migrations were modified.

---

## 3. Validation & Test Results

| Check | Command | Result |
|---|---|---|
| Prisma validation | `npx prisma validate` | **Passed** |
| Migration deploy (local DB) | `npx prisma migrate deploy` | **Passed** (`20261229222100_add_supabase_auth_user_id` applied) |
| Prisma Client generate | `npx prisma generate` | **Passed** (61 ms) |
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| Auth tests | `npm run test:auth` | **Passed** (6/6) |

*Note:* Did **not** connect to or modify the hosted Supabase Auth project.

---

## 4. Next Step

Stage A is complete. Stopping here and awaiting approval before starting **Stage B** (`src/features/auth/supabase-auth.ts` server-only adapter + env declarations).
