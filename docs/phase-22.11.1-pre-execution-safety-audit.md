# Phase 22.11.1 — Pre-Execution Safety Audit

**Date:** 2026-12-29  
**Project:** Little Canada  
**Audit Mode:** Strictly read-only (`--execute` NOT run; leftover record NOT deleted)  
**Final Recommendation:** **`READY FOR STAGE D EXECUTION REVIEW`**

---

## 1. Leftover Test Record Investigation

- **ID:** `cmy93tiy5000czwwlbk1ap8b7`
- **Email:** `p2210_orphan_1798572821326_v07ha5@littlecanada.local`
- **Mock Supabase UUID:** `22222222-2222-4222-8222-222222222222`
- **Role / Status:** `STAFF` / `isActive: true`
- **Created:** `2026-12-29T16:33:41.549Z`
- **Source:** Stage C test in `tests/phase-22-10-stage-c-auth-integration.test.ts` (orphan compensation test calling `createAdminStaff` with `actorUserId = "nonexistent-actor-id"`).
- **Why cleanup missed it:** `prisma.user.create` succeeded *first*, then `prisma.auditLog.create` failed on the `userId` foreign key constraint. Because `createAdminStaff` threw before returning `created.id`, the test never added it to `createdUserIds` (and compensating delete ran against mocked Supabase `fetch`).
- **Foreign-key references (verified via read-only `COUNT(*)`):**
  - `staff_sessions`: **`0`**
  - `table_sessions` (`openedById`): **`0`**
  - `table_sessions` (`closedById`): **`0`**
  - `payments`: **`0`**
  - `audit_logs`: **`0`**
  - `password_reset_tokens`: **`0`**
- **Location:** Local development PostgreSQL (`little_canada_dev`) only.
- **Safe to remove?** **Yes.** Recommended cleanup command (run manually after approval):
  ```sql
  DELETE FROM users WHERE id = 'cmy93tiy5000czwwlbk1ap8b7' AND email = 'p2210_orphan_1798572821326_v07ha5@littlecanada.local';
  ```
- **Follow-up code observation (not changed here):** Wrap `user.create` + `auditLog.create` in a single Prisma `$transaction` inside `createAdminStaff()` so an audit-log failure rolls back the PostgreSQL user row too.

---

## 2. Migration Execution Safety Audit

Inspected `src/features/auth/staff-migration.ts`, `scripts/migrate-staff-to-supabase.ts`, and `tests/phase-22-11-stage-d-staff-migration.test.ts`:

| Safety Rule | Verified Status |
|---|---|
| Dry-run performs zero PostgreSQL writes | **PASS** (stops before `updateMany`) |
| Dry-run performs zero mutating Supabase API calls | **PASS** (stops before `createSupabaseAuthUser`) |
| Real execution requires explicit `--execute` | **PASS** (`execute = args.has("--execute")`, default `false`) |
| Passing both `--dry-run` and `--execute` rejected | **PASS** (exits with code `1`) |
| Conditional atomic PostgreSQL UUID mapping | **PASS** (`updateMany({ where: { id, supabaseAuthUserId: null } })`) |
| Timeouts never blindly retried | **PASS** (`504` → `failed_timeout_unknown`) |
| Failed PG mapping triggers compensating delete | **PASS** (`deleteSupabaseAuthUser`) |
| Failed compensation records reconciliation UUID | **PASS** (`failed_needs_reconciliation` with `supabaseAuthUserId`) |
| Inactive accounts banned via Admin API | **PASS** (`ban_duration: "876000h"`) |
| Never auto-links existing Supabase identity by email | **PASS** (`409`/`422` → `failed_conflict`) |
| Preserves existing PostgreSQL `passwordHash` | **PASS** (never overwritten or cleared) |

---

## 3. Environment Safety Check (No Secrets Exposed)

- **PostgreSQL target:** Local PostgreSQL (`localhost`, database `little_canada_dev`).
- **Supabase target:** Hosted `*.supabase.co` (project ref redacted).
- **`SUPABASE_SERVICE_ROLE_KEY` server-only:** **Yes** (`NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` not present).
- *Note:* Only the user can confirm whether the hosted `*.supabase.co` project ref is dedicated to development/testing rather than production before approving `--execute`.

---

## 4. Final Dry-Run Output

Command:
```powershell
npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --dry-run
```
- **Exit code:** **`0`**
- **Total scanned:** `4`
- **Already linked:** `1` (`cmy93tiy5000czwwlbk1ap8b7` — leftover test row, safely skipped)
- **Eligible active:** `3` (`ADMIN`, `STAFF`, `KITCHEN` — all valid Argon2id PHC hashes)
- **Eligible inactive:** `0`
- **Invalid / skipped:** `0`
- **Conflicts:** `0`
- **Reconciliation cases:** `0`
- **Confirmed:** Zero PostgreSQL writes, zero mutating Supabase API calls, zero real Supabase users created or modified.

---

## 5. Final Recommendation

**`READY FOR STAGE D EXECUTION REVIEW`** — After you confirm the hosted `SUPABASE_URL` is your intended test project (and optionally delete the leftover test row `cmy93tiy5000czwwlbk1ap8b7`), `--execute` is safe to approve. Stopping here.
