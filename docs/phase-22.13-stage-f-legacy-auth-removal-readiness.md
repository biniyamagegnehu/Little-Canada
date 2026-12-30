# Phase 22.13 — Stage F: Legacy Authentication Removal Readiness Assessment

**Project:** Little Canada  
**Date:** 2026-12-29  
**Mode:** Strictly READ-ONLY Assessment (no application, schema, database, dependency, environment, or external auth mutations performed)  
**Previous Phase:** Phase 22.12 — Stage E Authentication Integration Verification

---

## 1. Executive Summary

Little Canada has completed Stage D (migration of the three real staff accounts — `ADMIN`, `STAFF`, and `KITCHEN` — to the development Supabase Auth project) and Stage E (comprehensive integration verification). All three migrated accounts authenticate through Supabase Auth via `/login`, while PostgreSQL remains authoritative for `User.id` (CUID), `role`, `isActive`, and `StaffSession` (`lc_staff_session`).

This assessment evaluates whether the repository is ready to remove the legacy Argon2 authentication implementation (`src/features/auth/password.ts`, the `argon2` package) and the `User.passwordHash` schema field/column.

**Final Verdict:** `CONDITIONALLY READY — ACTIONS REQUIRED`

The **production authentication runtime** is structurally ready to drop the legacy Argon2 fallback for linked accounts, because all real dev accounts are linked and new staff creation already writes `passwordHash: null`. However, **full removal cannot proceed safely yet** because:

1. **21 backend test files** still import `hashPassword` (and `tests/auth.test.ts` imports `verifyPassword`) from `@/features/auth/password` to seed local test users and authenticate via Argon2. Removing `argon2` before refactoring these tests will break the test suite.
2. **Production Supabase Auth migration** (if production uses a separate database or Supabase project from `little_canada_dev`) is **NOT VERIFIED**.
3. **Operational scripts** (`scripts/create-admin.ts`, `scripts/migrate-staff-to-supabase.ts`, and `src/features/auth/staff-migration.ts`) still rely on `passwordHash` and/or `hashPassword`.
4. **Dropping `User.passwordHash` immediately** would permanently eliminate the retained local Argon2id hashes used as a rollback safety net (for un-rotated passwords). Code removal and database column removal must be separated into distinct stages.

---

## 2. Files Inspected

A full codebase reference scan was executed across `src/`, `scripts/`, `tests/`, `prisma/`, and `package.json` (excluding `node_modules/` and `src/generated/prisma/`):

- **Core auth & services (`src/`):**
  - `src/features/auth/password.ts`
  - `src/features/auth/auth.ts`
  - `src/features/auth/password-reset.ts`
  - `src/features/auth/staff-migration.ts`
  - `src/features/auth/supabase-auth.ts`
  - `src/features/auth/types.ts`
  - `src/features/account-settings/service.ts`
  - `src/features/staff-management/service.ts`
  - `src/app/api/auth/forgot-password/route.ts`
  - `src/app/api/auth/reset-password/route.ts`
- **Schema & dependencies:**
  - `prisma/schema.prisma`
  - `package.json`
- **Scripts (`scripts/`):**
  - `scripts/create-admin.ts`
  - `scripts/migrate-staff-to-supabase.ts`
  - `scripts/verify-db-integrity.ts`
- **Test files (`tests/`):** 21 files importing `@/features/auth/password` plus 2 Stage B/D test files referencing `passwordHash` literals/contracts (listed in Sections 3 & 4).

> **Note on scan output:** `src/app/api/openapi.json` is a directory and produced a harmless PowerShell `Select-String` access warning; no source files inside it were skipped from the pattern check.

---

## 3. Remaining Argon2 Dependencies

### 3.1 Package Dependency
- `package.json:51` — `"argon2": "^0.45.2"` (native Node.js addon; primary Cloudflare Workers deployment blocker).

### 3.2 Production Source Files Importing `argon2` or `@/features/auth/password`
| File | Lines | Usage |
|---|---|---|
| `src/features/auth/password.ts` | 2, 7–37 | Directly imports `argon2`, defines `ARGON2_OPTIONS`, exports `hashPassword` and `verifyPassword`. |
| `src/features/auth/auth.ts` | 12, 74–80 | Imports `verifyPassword`; legacy fallback when `user.supabaseAuthUserId === null`. Linked accounts never fall back. |
| `src/features/account-settings/service.ts` | 5, 100–101, 227–228, 247–250 | Imports `hashPassword` and `verifyPassword`; legacy branch when `supabaseAuthUserId === null`. |
| `src/features/auth/password-reset.ts` | 8, 210–227, 299–318 | Imports `hashPassword` as default `hashPasswordFn`; unlinked legacy reset branch. |
| `src/features/staff-management/service.ts` | 5, 488–491 | Imports `hashPassword`; unlinked legacy password reset branch. New staff creation writes `passwordHash: null` (line 214). |

### 3.3 Files Referencing Argon2 Format Without Importing `argon2`
| File | Lines | Usage |
|---|---|---|
| `src/features/auth/staff-migration.ts` | 14, 69–99, 167–264 | Validates `$argon2id$v=19$m=19456,t=2,p=1$...` PHC strings via pure JS helper `isValidLittleCanadaArgon2idHash`. |
| `src/features/auth/supabase-auth.ts` | 30, 300, 316–317 | Accepts optional `passwordHash` in `createSupabaseAuthUser` input and maps it to `body.password_hash`. |

### 3.4 Scripts Importing `@/features/auth/password`
| File | Lines | Usage |
|---|---|---|
| `scripts/create-admin.ts` | 7, 141–155 | Imports `hashPassword` and writes `passwordHash` when bootstrapping an admin. |
| `scripts/migrate-staff-to-supabase.ts` | 5 | CLI entrypoint for Stage D Argon2id migration (delegates to `staff-migration.ts`). |

### 3.5 Tests Importing `@/features/auth/password` (21 files)
1. `tests/account-settings.test.ts` (line 11)
2. `tests/auth-api.test.ts` (line 9)
3. `tests/auth.test.ts` (line 15 — imports both `hashPassword` and `verifyPassword`)
4. `tests/authorization.test.ts` (line 12)
5. `tests/business-settings.test.ts` (line 10)
6. `tests/e2e-auth-flow.test.ts` (line 18)
7. `tests/forgot-password-and-etb.test.ts` (line 11)
8. `tests/kitchen-tracking.test.ts` (line 10)
9. `tests/menu.test.ts` (line 12)
10. `tests/orders.test.ts` (line 8)
11. `tests/payments.test.ts` (line 10)
12. `tests/phase-19-critical-resource-optimization.test.ts` (line 15)
13. `tests/phase-21-database-cleanup.test.ts` (line 8)
14. `tests/phase-22-10-stage-c-auth-integration.test.ts` (line 8)
15. `tests/reports.test.ts` (line 10)
16. `tests/security-integration.test.ts` (line 17)
17. `tests/staff-management.test.ts` (line 11)
18. `tests/staff-navigation.test.ts` (line 14)
19. `tests/system-e2e-integration.test.ts` (line 10)
20. `tests/table-sessions.test.ts` (line 10)
21. `tests/tables.test.ts` (line 10)

---

## 4. Remaining `passwordHash` Dependencies

### 4.1 Database Schema
- `prisma/schema.prisma:48` — `passwordHash String?` (nullable since Phase 22.8 Stage A).

### 4.2 Production Code
- `src/features/auth/auth.ts:46, 75, 80` — selects and checks `passwordHash` for unlinked accounts.
- `src/features/account-settings/service.ts:79, 100–101, 207, 227–228, 250` — selects, verifies, and updates `passwordHash` for unlinked accounts.
- `src/features/auth/password-reset.ts:300, 318` — writes `passwordHash` for unlinked accounts.
- `src/features/staff-management/service.ts:214, 488–491` — writes `null` on new staff creation; updates `passwordHash` on unlinked password reset.
- `src/features/auth/staff-migration.ts:122, 167, 175, 180, 188, 219, 264` — reads, validates, sends as `password_hash`, and preserves `passwordHash`.
- `src/features/auth/supabase-auth.ts:30, 316–317` — type/body mapping for `password_hash` import.
- `src/features/auth/types.ts:5` — comment only (documents omission).

### 4.3 Scripts
- `scripts/create-admin.ts:148, 155` — writes `passwordHash` on admin creation/upsert.
- `scripts/verify-db-integrity.ts:51, 64` — writes placeholder string `"hashed_placeholder_only"`.

### 4.4 Tests
- All 21 test files listed in Section 3.5 pass `passwordHash` when seeding temporary test users, and several assert `"passwordHash" in ... === false` in API response checks (those response-leak assertions should remain or be updated cleanly once the column is dropped).
- `tests/phase-22-11-stage-d-staff-migration.test.ts` — tests `isValidLittleCanadaArgon2idHash` and migration preservation of `passwordHash`.
- `tests/phase-22-9-supabase-auth-adapter.test.ts` — tests `createSupabaseAuthUser` with `passwordHash: DUMMY_HASH`.

---

## 5. Account and Rollback Risks

### 5.1 Current Local Development Account State (From Phase 22.11.2 / 22.12)
- **3 real staff accounts** (`ADMIN` `cmx9a2qlb00006swl4vws0ohh`, `STAFF` `cmy7nh8kz00034owl0ggn3m6e`, `KITCHEN` `cmy7nqi7300074owlhwne9br5`) are linked to hosted Supabase Auth with valid unique `supabaseAuthUserId` UUIDs and retained `passwordHash` values. Manual `/login` verification passed for all three.
- **1 leftover Stage C test record** remains in local `little_canada_dev`: `cmy93tiy5000czwwlbk1ap8b7` (`p2210_orphan_1798572821326_v07ha5@littlecanada.local`, mock UUID `22222222-2222-4222-8222-222222222222`, `passwordHash: null`, 0 FK references). It does not block login or migration, though it should be cleaned up deliberately outside this assessment.
- **Production database/Supabase environment:** `NOT VERIFIED`. If production is a separate Supabase project or database, Stage D must be executed and verified there before removing legacy auth code or dropping `passwordHash`.

### 5.2 Rollback Implications
- **Removing `argon2` and legacy fallback code** ends runtime fallback to local hashes immediately; any unlinked account would become unable to log in until linked in Supabase Auth.
- **Dropping the `passwordHash` DB column** is irreversible without restoring a database backup. Even while retained, `passwordHash` only matches passwords that have not been changed or reset inside Supabase Auth since Stage D.
- **Pre-existing non-blocking atomicity note:** `createAdminStaff()` does not wrap `user.create` + `auditLog.create` inside a single `$transaction`. Tracked for hardening, not a direct Argon2 dependency.

---

## 6. Removal Impact Analysis

| Target | Impact if Removed Now |
|---|---|
| `argon2` npm dependency (`package.json:51`) | **High (breaks build & tests).** Breaks `src/features/auth/password.ts`, 4 production services, `scripts/create-admin.ts`, and 21 test files. Removing it is required for Cloudflare Workers compatibility, so callers must be updated first. |
| Legacy verify/hash fallback in `auth.ts`, `account-settings/service.ts`, `password-reset.ts`, `staff-management/service.ts` | **Medium (manageable once unlinked accounts = 0).** Any account with `supabaseAuthUserId === null` loses login/password-change/reset capability. Must fail closed cleanly. |
| `prisma/schema.prisma` `passwordHash String?` field | **High.** Breaks Prisma client typings for `staff-migration.ts`, `create-admin.ts`, `verify-db-integrity.ts`, and 23 test files. |
| PostgreSQL `User.passwordHash` column | **Irreversible.** Permanently destroys retained legacy Argon2id hashes. Should be the final step in a separate phase after production soak time and verified backups. |
| Legacy auth tests (`tests/*.test.ts`) | **High.** All 21 files importing `hashPassword` must be migrated to a mocked Supabase Auth helper or session-seeding helper before `password.ts` is removed. |
| Migration scripts (`scripts/migrate-staff-to-supabase.ts`, `src/features/auth/staff-migration.ts`) | **Medium.** Needed only if another environment (e.g., production) still has unlinked legacy staff accounts to migrate. |

---

## 7. Required Prerequisites

Before removing legacy Argon2 authentication:

1. **Confirm target environments:** Verify whether production shares the dev Supabase/DB or has separate environments. If separate, run Stage D and verify login for every production staff account first.
2. **Verify zero unlinked active staff accounts:** Confirm `COUNT(*) WHERE "supabaseAuthUserId" IS NULL` is `0` in every target environment.
3. **Refactor test suite helper:** Introduce a test-only auth seeding helper (using mocked `verifyPasswordWithSupabase` or direct `StaffSession` creation) and migrate the 21 test files off `@/features/auth/password`.
4. **Update `scripts/create-admin.ts`:** Update admin bootstrapping to provision the user via Supabase Auth instead of writing a local Argon2id `passwordHash` (or retire the script with a clear replacement).
5. **Confirm verified DB backup** before eventually dropping the `passwordHash` column in a later phase.

---

## 8. Recommended Implementation Stages

Separate code removal (needed for Cloudflare Workers) from destructive schema/column removal:

- **Stage F.1 — Test & Bootstrap Script Decoupling (Non-breaking)**
  - Add a shared test helper for seeding linked staff + sessions without calling `argon2`.
  - Refactor the 21 test files off `hashPassword`/`verifyPassword`.
  - Update `scripts/create-admin.ts` to stop requiring `hashPassword`.
- **Stage F.2 — Remove Legacy Runtime Fallback & `argon2` Dependency (Workers Unblock)**
  - Remove legacy `supabaseAuthUserId === null` Argon2 branches in `auth.ts`, `account-settings/service.ts`, `password-reset.ts`, and `staff-management/service.ts` (fail closed if unlinked).
  - Delete `src/features/auth/password.ts` and remove `"argon2"` from `package.json` / lockfile.
  - **Keep** nullable `User.passwordHash` in Prisma and PostgreSQL temporarily for rollback safety and any remaining migration re-runs.
  - Re-run `tsc`, `lint`, full test suite, and Cloudflare Workers compatibility check.
- **Stage F.3 — Production Soak & Verification**
  - Deploy and verify Supabase Auth login/logout/reset/staff-management in production.
  - Confirm `scripts/migrate-staff-to-supabase.ts` is no longer needed.
- **Stage F.4 — Retire Migration Scripts & Drop `passwordHash` Column (Irreversible)**
  - Remove/archive `staff-migration.ts`, `migrate-staff-to-supabase.ts`, and `passwordHash` support in `supabase-auth.ts` (plus associated tests and `verify-db-integrity.ts` placeholders).
  - Take a verified PostgreSQL backup.
  - Apply a dedicated Prisma migration dropping `User.passwordHash`.

---

## 9. Actions That Must NOT Yet Be Performed

Do **NOT** perform any of the following until prerequisites are completed and explicit approval is given:

- Do **NOT** delete `src/features/auth/password.ts`.
- Do **NOT** remove `"argon2"` from `package.json` or update lockfiles.
- Do **NOT** remove legacy branches in `auth.ts`, `account-settings/service.ts`, `password-reset.ts`, or `staff-management/service.ts`.
- Do **NOT** remove `passwordHash` from `prisma/schema.prisma` or create/apply a migration dropping the column.
- Do **NOT** null out, overwrite, or delete existing `passwordHash` values in PostgreSQL.
- Do **NOT** delete `scripts/migrate-staff-to-supabase.ts` or `src/features/auth/staff-migration.ts` before production migration is confirmed complete.
- Do **NOT** delete the leftover Stage C test row (`cmy93tiy5000czwwlbk1ap8b7`) as part of this assessment.
- Do **NOT** modify Supabase Auth users or run `--execute` migrations without explicit approval.

---

## 10. Final Verdict

`CONDITIONALLY READY — ACTIONS REQUIRED`
