# Phase 22.14 — Stage F.1: Test and Bootstrap Script Decoupling

**Project:** Little Canada  
**Date:** 2026-12-29  
**Mode:** Controlled Implementation  
**Previous Phase:** Phase 22.13 — Stage F Legacy Authentication Removal Readiness Assessment  
**Final Verdict:** `PASS — READY FOR STAGE F.2 REVIEW`

---

## 1. Objective and Scope

Decouple automated tests that do not exercise legacy Argon2 credential verification from `@/features/auth/password`, introduce a shared test-only authentication helper with zero Argon2 or hosted Supabase dependencies, and assess `scripts/create-admin.ts`.

No production authentication code, Prisma schema, database column, `argon2` package, lockfile, migration script, environment variable, or hosted Supabase Auth user was modified.

---

## 2. Files Inspected

- `package.json`
- `scripts/create-admin.ts`
- `src/features/auth/auth.ts`
- `src/features/auth/session.ts`
- All 21 test files identified in Phase 22.13 as importing `@/features/auth/password`:
  - `tests/account-settings.test.ts`
  - `tests/auth-api.test.ts`
  - `tests/auth.test.ts`
  - `tests/authorization.test.ts`
  - `tests/business-settings.test.ts`
  - `tests/e2e-auth-flow.test.ts`
  - `tests/forgot-password-and-etb.test.ts`
  - `tests/kitchen-tracking.test.ts`
  - `tests/menu.test.ts`
  - `tests/orders.test.ts`
  - `tests/payments.test.ts`
  - `tests/phase-19-critical-resource-optimization.test.ts`
  - `tests/phase-21-database-cleanup.test.ts`
  - `tests/phase-22-10-stage-c-auth-integration.test.ts`
  - `tests/reports.test.ts`
  - `tests/security-integration.test.ts`
  - `tests/staff-management.test.ts`
  - `tests/staff-navigation.test.ts`
  - `tests/system-e2e-integration.test.ts`
  - `tests/table-sessions.test.ts`
  - `tests/tables.test.ts`

---

## 3. Files Modified / Created

- **Created:**
  - `tests/helpers/auth-test-helpers.ts`
  - `docs/phase-22.14-stage-f1-test-bootstrap-decoupling.md`
- **Modified (12 session-only test files refactored off `@/features/auth/password`):**
  - `tests/authorization.test.ts`
  - `tests/business-settings.test.ts`
  - `tests/kitchen-tracking.test.ts`
  - `tests/menu.test.ts`
  - `tests/orders.test.ts`
  - `tests/payments.test.ts`
  - `tests/phase-21-database-cleanup.test.ts`
  - `tests/reports.test.ts`
  - `tests/staff-navigation.test.ts`
  - `tests/system-e2e-integration.test.ts`
  - `tests/table-sessions.test.ts`
  - `tests/tables.test.ts`

Unused `createStaffSession` imports left over after refactoring were removed in 9 of those files so ESLint passes with 0 errors and 0 warnings.

---

## 4. Shared Test Helper Design

**Location:** `tests/helpers/auth-test-helpers.ts`

Exports:
- `createTestSupabaseAuthUserId()` — generates an isolated UUID (`crypto.randomUUID()`), never calls hosted Supabase Auth.
- `buildSessionCookieHeader(rawToken)` — formats `${SESSION_COOKIE_NAME}=${rawToken}` using the real application cookie name.
- `generateSessionToken`, `hashSessionToken` — re-exported from `@/features/auth/session`.
- `createLinkedTestUser(prisma, input)` — creates a PostgreSQL `User` with `passwordHash: null` and an isolated test `supabaseAuthUserId`.
- `createLinkedTestUserWithSession(prisma, input)` — creates a linked test user plus a real DB-backed `StaffSession` via `createStaffSession(user.id, prisma)`.
- `createUnlinkedLegacyTestUser(prisma, input)` — creates an unlinked legacy fixture (`supabaseAuthUserId: null`) taking a caller-provided hash so the helper itself has **zero** `argon2` dependency.

Design guarantees:
- Zero imports of `argon2` or `@/features/auth/password`.
- Zero real Supabase Auth API calls.
- Zero production auth bypasses; uses the real `createStaffSession` and `SESSION_COOKIE_NAME`.
- Does not print secrets or raw session tokens.

---

## 5. Status of All 21 Test Files

| Test File | Pattern | Status |
|---|---|---|
| `tests/authorization.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/business-settings.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/kitchen-tracking.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/menu.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/orders.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUser`) |
| `tests/payments.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/phase-21-database-cleanup.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUser`) |
| `tests/reports.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/staff-navigation.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/system-e2e-integration.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`, both `before` and dynamic-role user) |
| `tests/table-sessions.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/tables.test.ts` | `SESSION_ONLY` | **Refactored** (`createLinkedTestUserWithSession`) |
| `tests/auth.test.ts` | `CREDENTIAL_LOGIN, VERIFY_PW` | **Intentionally retained** — tests `hashPassword`/`verifyPassword` (Argon2id) and legacy credential login. |
| `tests/phase-22-10-stage-c-auth-integration.test.ts` | `CREDENTIAL_LOGIN, RESET_PW, SUPABASE_LINKED` | **Intentionally retained** — tests dual-path linked vs legacy Argon2 behavior. |
| `tests/phase-19-critical-resource-optimization.test.ts` | `RESET_PW` | **Intentionally retained** — verifies invalid tokens are rejected before Argon2id hashing. |
| `tests/account-settings.test.ts` | `CREDENTIAL_LOGIN` | **Intentionally retained** — exercises unlinked legacy credential verification and Argon2id password change. |
| `tests/forgot-password-and-etb.test.ts` | `CREDENTIAL_LOGIN, RESET_PW` | **Intentionally retained** — exercises unlinked legacy password reset and credential login. |
| `tests/staff-management.test.ts` | `CREDENTIAL_LOGIN` | **Intentionally retained** — exercises staff creation/reset and credential login. |
| `tests/auth-api.test.ts` | `CREDENTIAL_LOGIN` | **Intentionally retained** — exercises `POST /api/auth/login` credential flow on unlinked fixtures. |
| `tests/e2e-auth-flow.test.ts` | `CREDENTIAL_LOGIN` | **Intentionally retained** — exercises end-to-end `POST /api/auth/login` flow on unlinked fixtures. |
| `tests/security-integration.test.ts` | `CREDENTIAL_LOGIN` | **Intentionally retained** — exercises HTTP login security invariants on unlinked fixtures. |

---

## 6. Remaining Legacy Password Imports and Justifications

Post-refactor scan for `@/features/auth/password` and `from "argon2"`:

### A. Production runtime dependency (retained intentionally)
- `src/features/auth/password.ts:2` — `import argon2 from "argon2"`
- `src/features/auth/auth.ts:12` — legacy unlinked login fallback
- `src/features/account-settings/service.ts:5` — legacy unlinked email/password change
- `src/features/auth/password-reset.ts:8` — legacy unlinked password reset
- `src/features/staff-management/service.ts:5` — legacy unlinked staff password reset

### B. Bootstrap / migration tooling dependency (retained intentionally)
- `scripts/create-admin.ts:7` — see Section 7 below.

### C. Tests of legacy behavior / unlinked credential flow (9 files, retained intentionally)
- `tests/auth.test.ts:15`
- `tests/phase-22-10-stage-c-auth-integration.test.ts:8`
- `tests/phase-19-critical-resource-optimization.test.ts:15`
- `tests/account-settings.test.ts:11`
- `tests/forgot-password-and-etb.test.ts:11`
- `tests/staff-management.test.ts:11`
- `tests/auth-api.test.ts:9`
- `tests/e2e-auth-flow.test.ts:18`
- `tests/security-integration.test.ts:17`

### D. Unnecessary test setup dependencies remaining
- **None (0).** All 12 session-only test files were refactored off `@/features/auth/password`.

*(Note: `src/app/api/auth/forgot-password/route.ts`, `src/app/api/auth/reset-password/route.ts`, `tests/forgot-password-and-etb.test.ts:16`, `tests/phase-19-critical-resource-optimization.test.ts:20`, and `tests/phase-22-10-stage-c-auth-integration.test.ts:12` matched the substring `@/features/auth/password` because they import `@/features/auth/password-reset`, which is a separate module.)*

---

## 7. Admin Bootstrap Script Outcome (`scripts/create-admin.ts`)

**Outcome:** **Left unchanged intentionally.**

Reasons:
1. `createAdminStaff()` in `src/features/staff-management/service.ts` deliberately blocks `ADMIN` role creation (privilege-escalation protection), so there is no existing reusable `ADMIN` provisioning helper in the codebase.
2. `scripts/create-admin.ts` is an **upsert** CLI capable of both creating a new `ADMIN` and updating an existing `ADMIN` (which may be unlinked or already linked to Supabase Auth).
3. Stage F.1 prohibits creating or modifying hosted Supabase Auth users and prohibits inventing a new provisioning workflow inside this phase.

**Recommendation:** Replace `scripts/create-admin.ts` in a dedicated operator-tooling step during/before Stage F.2 with explicit `--execute` safety, duplicate/linked-account handling, and compensating cleanup on PostgreSQL failure.

---

## 8. Argon2 Dependency Audit

- `package.json`: `"argon2": "^0.45.2"` — **unchanged (still installed)**.
- `prisma/schema.prisma`: `passwordHash String?` — **unchanged**.
- `src/features/auth/password.ts` — **unchanged**.
- `scripts/migrate-staff-to-supabase.ts` and `src/features/auth/staff-migration.ts` — **unchanged**.

---

## 9. Verification Results

First sandboxed run of the DB-backed tests failed to connect to localhost PostgreSQL (`127.0.0.1:5432`) due to the sandbox network boundary. Rerunning with unsandboxed localhost DB access succeeded cleanly:

| Command | Exit Code | Result |
|---|---|---|
| `npx tsc --noEmit` | `0` | 0 errors |
| `npm run lint` | `0` | 0 errors, 0 warnings |
| `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/authorization.test.ts tests/business-settings.test.ts tests/kitchen-tracking.test.ts tests/menu.test.ts tests/orders.test.ts tests/payments.test.ts` | `0` | 6 suites, **23 passed**, 0 failed, 0 skipped |
| `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-21-database-cleanup.test.ts tests/reports.test.ts tests/staff-navigation.test.ts tests/system-e2e-integration.test.ts tests/table-sessions.test.ts tests/tables.test.ts` | `0` | 6 suites, **19 passed**, 0 failed, 0 skipped |
| `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/auth.test.ts tests/auth-api.test.ts tests/account-settings.test.ts tests/forgot-password-and-etb.test.ts tests/security-integration.test.ts tests/staff-management.test.ts tests/phase-22-10-stage-c-auth-integration.test.ts tests/phase-22-11-stage-d-staff-migration.test.ts tests/phase-22-9-supabase-auth-adapter.test.ts` | `0` | 9 suites, **40 passed**, 0 failed, 0 skipped |

**Total tests executed:** **82 passed, 0 failed, 0 cancelled, 0 skipped**.

---

## 10. Database and Supabase Safety Confirmation

- No Prisma migrations created or applied.
- No existing real staff/admin database records modified. (Tests created and cleaned up their own isolated temporary records.)
- No hosted Supabase Auth API calls made; Stage C mocked `globalThis.fetch` and Stage D used in-memory/mocked repositories.
- No `.env*` files modified.
- No Git state-changing operations performed.

---

## 11. Outstanding Blockers (for Stage F.2)

1. Confirm whether production uses a separate database / Supabase project from `little_canada_dev`, and verify zero unlinked active staff accounts exist there.
2. Replace or retire `scripts/create-admin.ts` with a dedicated Supabase Auth-backed admin bootstrap flow.
3. In Stage F.2, refactor or retire the 9 remaining legacy credential/reset tests alongside removing the legacy Argon2 runtime fallback and `argon2` dependency (keeping nullable `User.passwordHash` in Prisma/PostgreSQL temporarily).

---

## 12. Recommended Next Phase

**Stage F.2 — Remove Legacy Runtime Fallback & `argon2` Dependency** (explicitly reviewed and approved before starting; keep the nullable `User.passwordHash` DB column temporarily for rollback safety).

---

## 13. Final Verdict

`PASS — READY FOR STAGE F.2 REVIEW`
