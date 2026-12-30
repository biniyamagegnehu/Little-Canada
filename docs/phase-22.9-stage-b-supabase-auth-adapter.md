# Phase 22.9 — Stage B: Supabase Auth REST Adapter

**Date:** 2026-12-29  
**Prerequisite:** Phase 22.8 — Stage A completed and approved  
**Scope:** Stage B only — server-only Web-standard Supabase Auth REST adapter + env declarations + mocked tests.  
**Constraints respected:** Zero new dependencies (no `@supabase/supabase-js`), zero Node.js built-ins, zero native addons, no existing auth/staff/account route changes, no schema changes, no real Supabase user modifications, no `.env.local` modifications, no Argon2 removal, no Git operations.

---

## 1. Files Created & Modified

### Created
- `src/features/auth/supabase-auth.ts`
- `tests/phase-22-9-supabase-auth-adapter.test.ts`
- `docs/phase-22.9-stage-b-supabase-auth-adapter.md`

### Modified
- `src/lib/config/env.ts` (added server-only `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- `.env.example` (documented the three server-only variables; `sb_publishable_...` → `SUPABASE_ANON_KEY`, `sb_secret_...` → `SUPABASE_SERVICE_ROLE_KEY`)

---

## 2. Adapter Functions (`src/features/auth/supabase-auth.ts`)

| Function | Endpoint | Auth Key | Responsibility |
|---|---|---|---|
| `getRequiredSupabaseAuthConfig()` | N/A | Server env | Validates and normalizes `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; throws safe `AppError(500)` if missing |
| `verifyPasswordWithSupabase()` | `POST /auth/v1/token?grant_type=password` | `apikey: anonKey` | Verifies credentials; returns only `{ supabaseAuthUserId, email }` (or `null` on 400/401); never returns provider tokens; triggers best-effort `POST /auth/v1/logout?scope=local` |
| `createSupabaseAuthUser()` | `POST /auth/v1/admin/users` | `serviceRoleKey` | Supports either Argon2id `password_hash` import OR plaintext `password`, `email_confirm`, and `banned` (`ban_duration: "876000h"`) |
| `updateSupabaseAuthUser()` | `PUT /auth/v1/admin/users/:id` | `serviceRoleKey` | Updates explicitly allowed fields (`email`, `emailConfirm`, `password`, `banned`) only |
| `deleteSupabaseAuthUser()` | `DELETE /auth/v1/admin/users/:id` | `serviceRoleKey` | Deletes user; treats HTTP `404` as harmless `"missing"` |
| `setSupabaseAuthBanStatus()` | `PUT /auth/v1/admin/users/:id` | `serviceRoleKey` | Centralized ban (`"876000h"`) / unban (`"none"`) |

---

## 3. Error Handling & Security Review

- **Timeouts:** Uses `AbortController` (`10_000 ms` default); returns HTTP `504` clearly noting `"Operation status is unknown"` so callers do not blindly assume a timed-out mutation did not succeed.
- **No blind retries** on non-idempotent create/delete calls.
- **No secret leakage:** Raw Supabase response bodies, keys, passwords, hashes, and provider tokens are never logged, persisted, or included in thrown `AppError` messages.
- **Temporary sessions:** `revokeTemporarySupabaseSession()` calls `POST /auth/v1/logout?scope=local` immediately after valid login; logout failures log a safe warning without failing the verified login.
- **No `NEXT_PUBLIC_` prefixes** on any Supabase Auth variable.
- **Zero Node.js built-ins or native dependencies** inside `supabase-auth.ts`.

---

## 4. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Stage B adapter tests | `npx tsx --conditions=react-server --test tests/phase-22-9-supabase-auth-adapter.test.ts` | **Passed** (7/7 — mocked `fetch` only, zero real Supabase calls) |

---

## 5. Phase 22.9.2 Header Correction

- **Removed `Authorization: Bearer ${config.serviceRoleKey}`** from `createSupabaseAuthUser`, `updateSupabaseAuthUser`, and `deleteSupabaseAuthUser` (and by delegation `setSupabaseAuthBanStatus`).
- The new `sb_secret_...` key is **not** a JWT and is now sent strictly via `apikey: config.serviceRoleKey`.
- `verifyPasswordWithSupabase` continues sending `apikey: config.anonKey` (no `Authorization` header).
- `revokeTemporarySupabaseSession` continues sending `apikey: config.anonKey` and `Authorization: Bearer ${accessToken}`.
- Updated `tests/phase-22-9-supabase-auth-adapter.test.ts` to assert exact `apikey` and `Authorization` headers across **login, logout, create, update, ban, unban, and delete** (including 404).

---

## 6. Next Step

Stopping after **Phase 22.9.2**. Awaiting approval before beginning **Stage C** (wiring `auth.ts`, `staff-management/service.ts`, `account-settings/service.ts`, and `password-reset.ts` to `supabase-auth.ts`).
