# Phase 22.15 — Stage F.2: Remove Legacy Runtime Fallback and Argon2 Dependency

**Project:** Little Canada  
**Date:** 2026-12-30  
**Environment:** Development only  
**Previous Phase:** Phase 22.14 — Stage F.1 Test and Bootstrap Script Decoupling  
**Final Verdict:** `PASS — LEGACY ARGON2 RUNTIME REMOVED`

---

## 1. Pre-Implementation Dependency Audit (Checkpoint 1)

Inspected current source code across all legacy authentication paths before modifying anything:
- `src/features/auth/password.ts` — sole direct importer of `argon2`.
- `src/features/auth/auth.ts` — legacy `supabaseAuthUserId === null` Argon2 verify fallback.
- `src/features/auth/password-reset.ts` — legacy `hashPasswordFn` default and unlinked reset branch.
- `src/features/account-settings/service.ts` — legacy `verifyPassword` / `hashPassword` branches for unlinked email/password changes.
- `src/features/staff-management/service.ts` — legacy `hashPassword` branch in `resetAdminStaffPassword`.
- `scripts/create-admin.ts` — legacy `hashPassword` upsert CLI.
- All 9 remaining test files importing `@/features/auth/password` (`auth`, `auth-api`, `e2e-auth-flow`, `security-integration`, `account-settings`, `forgot-password-and-etb`, `staff-management`, `phase-19-critical-resource-optimization`, `phase-22-10-stage-c-auth-integration`).

---

## 2. Files Modified and Deleted

### Deleted
- `src/features/auth/password.ts`

### Modified — Production Runtime (legacy branches removed; unlinked accounts fail closed)
- `src/features/auth/auth.ts` — removed `verifyPassword` import, `passwordHash` select, and Argon2 branch; unlinked accounts fail closed with generic `401`.
- `src/features/auth/password-reset.ts` — removed `hashPassword` import, `hashPasswordFn` parameter, and unlinked reset branch; unlinked accounts fail closed with `INVALID_RESET_TOKEN_MESSAGE` (`400`) before claiming any token.
- `src/features/account-settings/service.ts` — removed `hashPassword`/`verifyPassword` imports, `passwordHash` selects, and unlinked branches; unlinked accounts fail closed with `403`.
- `src/features/staff-management/service.ts` — removed `hashPassword` import and unlinked reset branch; unlinked staff password resets fail closed with `409`.

### Modified — Bootstrap Tooling
- `scripts/create-admin.ts` — replaced Argon2 upsert flow with Supabase Auth provisioning (`createSupabaseAuthUser`, `updateSupabaseAuthUser`, `deleteSupabaseAuthUser`). Defaults to **DRY-RUN** (zero Supabase calls, zero DB writes) and requires explicit `--execute`. Refuses to escalate non-`ADMIN` accounts, refuses to auto-link unlinked accounts, writes `passwordHash: null` on new `ADMIN` creation, compensates on PostgreSQL failure, and records audit logs. **Not executed in this phase.**

### Modified — Test Infrastructure & 9 Refactored Test Files
- `tests/helpers/auth-test-helpers.ts` — added `MOCK_SUPABASE_CONFIG`, `createMockSupabaseFetch`, and `withMockedSupabaseEnv` for isolated in-memory Supabase Auth mocking (restores `globalThis.fetch` and `SUPABASE_*` env vars in `finally`).
- `tests/auth.test.ts`
- `tests/auth-api.test.ts`
- `tests/e2e-auth-flow.test.ts`
- `tests/security-integration.test.ts`
- `tests/account-settings.test.ts`
- `tests/forgot-password-and-etb.test.ts`
- `tests/staff-management.test.ts`
- `tests/phase-19-critical-resource-optimization.test.ts`
- `tests/phase-22-10-stage-c-auth-integration.test.ts`

### Modified — Dependencies
- `package.json` & `package-lock.json` — removed `argon2` via `npm uninstall argon2 --no-audit --no-fund` (`removed 6 packages`).

---

## 3. Test Refactoring Details (Checkpoint 2)

- **Zero hosted Supabase Auth calls** were made during automated testing.
- **Route Handler tests** (`auth-api`, `e2e-auth-flow`, `security-integration`, `account-settings`, `staff-management`) use `withMockedSupabaseEnv` + `createMockSupabaseFetch` so they exercise the full production path (`loginPost` / `emailPatch` / `passwordPost` / `createStaffPost` / `resetStaffPasswordPost` → Supabase REST adapter → mocked in-memory fetch → real PostgreSQL `StaffSession` & cookies).
- **Unit & service tests** (`auth`, `forgot-password-and-etb`, `phase-19-critical-resource-optimization`, `phase-22-10-stage-c-auth-integration`) inject `supabaseOptions` directly.
- **Replaced Argon2-specific assertions** with architecture assertions:
  - `tests/auth.test.ts`: valid linked Supabase login, wrong password rejection, UUID mismatch rejection, and **unlinked account failing closed** without calling Supabase.
  - `tests/phase-19-critical-resource-optimization.test.ts`: verifies invalid/expired/used/inactive/non-ADMIN reset tokens are rejected **before** any remote Supabase Auth call (`remoteCalls === 0`).
  - `tests/phase-22-10-stage-c-auth-integration.test.ts`: verifies unlinked accounts **fail closed** (never call Supabase, never fall back to Argon2).
- Minor cosmetic note: two existing `it(...)` description strings still mention "Argon2" / "hashes passwords" (`phase-22-10-stage-c-auth-integration.test.ts` and `staff-management.test.ts`); their assertions now test the Supabase Auth and fail-closed behavior.

---

## 4. Admin Bootstrap Outcome (Checkpoint 3)

`scripts/create-admin.ts` was replaced with a safe Supabase Auth-backed CLI that:
- Defaults to dry-run and requires explicit `--execute`.
- Rejects non-`ADMIN` accounts (no privilege escalation).
- Rejects unlinked accounts (must be migrated via `scripts/migrate-staff-to-supabase.ts`).
- Creates Supabase Auth identity first, writes PG `User` with `passwordHash: null`, and executes compensating `deleteSupabaseAuthUser` if PG fails.
- Never prints passwords, hashes, service-role keys, or tokens.
- Has **zero** Argon2 dependency and was **not executed**.

---

## 5. Legacy Runtime & Argon2 Removal (Checkpoint 4)

- Verified zero remaining imports of `@/features/auth/password` or `from "argon2"` across `src/`, `scripts/`, and `tests/`.
- Deleted `src/features/auth/password.ts`.
- Ran `npm uninstall argon2 --no-audit --no-fund`.
- Verified `npm ls argon2 --all` returns `-- (empty)` (zero direct or transitive dependency).
- *(Windows note: npm printed a harmless `EPERM` cleanup warning for a locked temp folder `node_modules/.argon2-GK7imDDa/prebuilds/win32-x64/argon2.glibc.node`; `argon2` itself is completely absent from `package.json`, `package-lock.json`, and `npm ls argon2 --all`.)*

---

## 6. Database Preservation Confirmation

- `prisma/schema.prisma` still contains `passwordHash String?` (unchanged).
- PostgreSQL `User.passwordHash` column was **NOT** dropped, modified, cleared, or overwritten.
- No Prisma migration was created or applied.
- No existing real staff accounts or leftover Stage C test record were modified or deleted.
- `scripts/migrate-staff-to-supabase.ts` and `src/features/auth/staff-migration.ts` remain intact for future environments if needed.

---

## 7. Verification Results (Checkpoint 5)

| Command | Exit Code | Result |
|---|---|---|
| `npx tsc --noEmit` | `0` | 0 errors |
| `npm run lint` | `0` | 0 errors, 0 warnings |
| `npm ls argon2 --all` | `0` | `-- (empty)` |
| `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/auth.test.ts tests/auth-api.test.ts tests/e2e-auth-flow.test.ts tests/authorization.test.ts tests/security-integration.test.ts tests/account-settings.test.ts tests/forgot-password-and-etb.test.ts tests/staff-management.test.ts tests/phase-19-critical-resource-optimization.test.ts tests/phase-22-10-stage-c-auth-integration.test.ts tests/phase-22-11-stage-d-staff-migration.test.ts tests/phase-22-9-supabase-auth-adapter.test.ts` | `0` | 15 suites, **53 passed**, 0 failed, 0 skipped |
| `npm run build` | `0` | All 51 routes compiled and generated cleanly (rerun outside sandbox because Turbopack requires NTFS junction creation) |

---

## 8. Cloudflare Workers Compatibility Findings

Removing `argon2` eliminates the native Node.js password-hashing blocker. Remaining independent Workers compatibility items (out of scope for Phase 22.15, not modified):
1. OpenNext / Wrangler deployment configuration (`wrangler.*`, `open-next.config.ts`).
2. Dynamic filesystem access in `src/features/menu/storage/local-product-image-storage.ts` (Turbopack flagged `path.join`/`path.resolve` during `npm run build`) and any homepage `node:fs` usage.
3. Prisma + Hyperdrive connection pooling integration.
4. Brevo SDK runtime compatibility on Cloudflare Workers.

---

## 9. Outstanding Issues / Follow-Up Items

- Cosmetic: two test description strings in `phase-22-10-stage-c-auth-integration.test.ts` and `staff-management.test.ts` still mention legacy wording ("Argon2" / "hashes passwords").
- Retained historical column `User.passwordHash` and migration utility (`staff-migration.ts` / `migrate-staff-to-supabase.ts`) intentionally kept for later assessment (Stage F.4).
- Leftover Stage C test row in `little_canada_dev` (`cmy93tiy5000czwwlbk1ap8b7`) remains untouched per safety rules.

---

## 10. Recommended Next Phase

**Phase 22.16 — Cloudflare Workers Deployment Preparation** (OpenNext/Wrangler setup, `local-product-image-storage.ts` dynamic FS isolation, Hyperdrive/Prisma adapter check, Brevo Workers compatibility), with `User.passwordHash` column retirement deferred to a separate later phase after production soak time and verified backups.

---

## 11. Final Verdict

`PASS — LEGACY ARGON2 RUNTIME REMOVED`
