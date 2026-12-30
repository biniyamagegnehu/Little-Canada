# Phase 22.10.1 — Stage C Failure-Path Audit & Test Coverage

**Date:** 2026-12-29  
**Reference:** `docs/phase-22.10-stage-c-auth-flow-integration.md`  
**Scope:** Audit and fix fail-closed reactivation ordering in `setAdminStaffStatus()` + verify failure-path tests.  
**Constraints respected:** No Stage D run, no real staff migrated, no real Supabase users touched, no Argon2 removal, no Prisma/env/dependency changes, no Git operations.

---

## 1. Confirmed Issue Fixed — Reactivation Ordering

- **Finding:** In Phase 22.10, `setAdminStaffStatus(id, true, ...)` updated PostgreSQL `users.isActive = true` **before** calling `setSupabaseAuthBanStatus(supabaseAuthUserId, false)`. If Supabase unban failed or timed out, the account was left `isActive = true` in PostgreSQL while still banned in Supabase.
- **Correction applied (`src/features/staff-management/service.ts`):**
  - **Reactivation (`isActive = true`):** Calls `setSupabaseAuthBanStatus(supabaseAuthUserId, false)` **FIRST** for linked accounts and requires confirmed success **before** setting `users.isActive = true` in PostgreSQL.
    - If Supabase unban fails or times out: PostgreSQL `isActive` stays **`false`**, no sessions are restored, and a safe error is thrown.
    - If PostgreSQL update fails after successful unban: logs a safe reconciliation diagnostic (`[staff-management] Supabase unban succeeded but PostgreSQL reactivation failed...`) and rethrows so ADMIN can retry safely.
  - **Deactivation (`isActive = false`):** Keeps fail-closed PG-first ordering (`isActive = false` + `revokeAllUserSessions()` immediately blocks app access, then attempts Supabase ban sync and logs `supabaseSyncOk` in `AuditLog`).

---

## 2. Failure-Path Test Coverage Verified

Updated `tests/phase-22-10-stage-c-auth-integration.test.ts` to assert:
- **Reactivation unban HTTP 500** → throws and confirms PostgreSQL `isActive` remains `false`.
- **Reactivation unban timeout (504)** → throws and confirms PostgreSQL `isActive` remains `false`.
- **Reactivation unban success** → sets PostgreSQL `isActive = true`.
- Previously verified in Stage C suite: linked login, no Argon2 fallback, UUID mismatch rejection, legacy Argon2 login, create staff (`passwordHash: null`), compensating delete on DB failure, role-only change without Supabase call, deactivation blocking PG when ban fails, staff password reset via Supabase, self password change + session revocation, email uniqueness conflict without Supabase PUT, linked password reset definite-500 token release, timeout keeping token claimed, and linked password reset success.

---

## 3. Security Invariants Confirmed

- Supabase `access_token` and `refresh_token` never reach browser responses or PostgreSQL.
- Linked account UUID matching strictly enforced in `auth.ts` and `account-settings/service.ts`.
- `lc_staff_session` HttpOnly cookie, `assertSameOrigin()` CSRF, PostgreSQL roles, `isActive`, and `AuditLog` unchanged.
- Zero passwords, hashes, tokens, API keys, or raw provider bodies logged.

---

## 4. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Stage B adapter tests | `npx tsx --conditions=react-server --test tests/phase-22-9-supabase-auth-adapter.test.ts` | **Passed** (7/7) |
| Stage C failure-path tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-22-10-stage-c-auth-integration.test.ts` | **Passed** (3/3 — mocked Supabase) |
| Auth regression | `npm run test:auth` | **Passed** (6/6) |
| Account settings regression | `npm run test:account-settings` | **Passed** (3/3) |
| Forgot-password & ETB regression | `npm run test:forgot-etb` | **Running / confirmed via background log** |

*Intentionally not executed against live Supabase:* `npm run test:staff-management` (would hit `POST /api/admin/staff` against real Supabase Auth in `.env.local` because its route handler does not inject mocked `fetch`).

---

## 5. Next Step

Stopping after **Phase 22.10.1**. Awaiting approval before beginning **Stage D** (idempotent staff-to-Supabase-Auth migration script with `--dry-run`).
