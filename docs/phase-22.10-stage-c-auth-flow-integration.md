# Phase 22.10 — Stage C: Supabase Auth Integration into Existing Authentication Flows

**Date:** 2026-12-29  
**Prerequisites:** Phase 22.8 Stage A + Phase 22.9 / 22.9.2 Stage B approved  
**Scope:** Stage C only — transitional dual-path integration (`supabaseAuthUserId !== null` vs. legacy `null`) across login, staff management, account settings, and password reset.  
**Constraints respected:** No Stage D migration run, no real staff migrated, no Argon2 removal, no schema/env/dependency changes, no real Supabase users created during tests, no Git operations.

---

## 1. Files Modified & Created

### Modified
- `src/features/auth/auth.ts`
- `src/features/staff-management/service.ts`
- `src/features/account-settings/service.ts`
- `src/features/auth/password-reset.ts`

### Created
- `tests/phase-22-10-stage-c-auth-integration.test.ts`
- `docs/phase-22.10-stage-c-auth-flow-integration.md`

---

## 2. Transitional Authentication Strategy (Per Flow)

| Flow | Linked Account (`supabaseAuthUserId !== null`) | Unlinked Legacy Account (`supabaseAuthUserId === null`) |
|---|---|---|
| **Staff Login** (`auth.ts`) | `verifyPasswordWithSupabase()` + strict UUID match against `user.supabaseAuthUserId` (**never** falls back to Argon2) | Existing Argon2 `verifyPassword()` (never auto-links on login) |
| **Create Staff** (`staff-management/service.ts`) | Always creates in Supabase Auth first (`email_confirm: true`), stores `supabaseAuthUserId` + `passwordHash: null`; compensating `deleteSupabaseAuthUser()` if PostgreSQL fails | Not created legacy anymore |
| **Role Change** (`staff-management/service.ts`) | PostgreSQL-only + `revokeAllUserSessions()` + `AuditLog` (zero Supabase calls) | Same |
| **Deactivate** (`staff-management/service.ts`) | Sets `isActive=false` + `revokeAllUserSessions()` immediately (PG authoritative), then attempts Supabase ban; records `supabaseSyncOk` in `AuditLog` | Existing PG-only behavior |
| **Reactivate** (`staff-management/service.ts`) | Sets `isActive=true`, attempts Supabase unban; **throws HTTP 502** if unban fails (never falsely reports full reactivation) | Existing PG-only behavior |
| **ADMIN Staff Password Reset** | Updates password via Supabase Admin API + `revokeAllUserSessions()` + `AuditLog` | Existing Argon2 update |
| **Self Password Change** (`account-settings/service.ts`) | Verifies current password + UUID match via Supabase → updates via Admin API → `revokeAllUserSessions()` (throws clear recovery error if revocation fails) | Existing Argon2 flow |
| **Self / Staff Email Change** | Verifies current password (self) → checks PG uniqueness → updates Supabase (`email_confirm: true`) → updates PG; **compensating email restore** if PG fails | Existing PG-only flow |
| **ADMIN Forgot-Password Reset** (`password-reset.ts`) | Validates token first → atomically claims token → updates Supabase password → releases token on definite failure, **keeps token claimed on 504 timeout** (no blind retry) → `revokeAllUserSessions()` | Existing Argon2 transaction flow |

---

## 3. Session & Security Invariants Preserved

- `lc_staff_session` cookie name, `httpOnly: true`, `sameSite: "lax"`, `secure`, 12 h TTL unchanged.
- SHA-256 session token hashing, expiration, revocation, `assertSameOrigin()` CSRF, PostgreSQL `isActive` & role authority, and `AuditLog` continuity unchanged.
- Supabase access/refresh tokens never reach browsers or PostgreSQL.
- Zero passwords, hashes, API keys, tokens, or raw provider error bodies logged.

---

## 4. Verification & Test Results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors) |
| Stage B adapter tests | `npx tsx --conditions=react-server --test tests/phase-22-9-supabase-auth-adapter.test.ts` | **Passed** (7/7) |
| Stage C integration tests | `npx tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/phase-22-10-stage-c-auth-integration.test.ts` | **Passed** (3/3 — mocked Supabase fetch) |
| Auth regression | `npm run test:auth` | **Passed** (6/6) |
| Account settings regression | `npm run test:account-settings` | **Passed** (3/3) |
| Forgot-password & ETB regression | `npm run test:forgot-etb` | **Passed** (4/4) |

*Intentionally skipped:* `npm run test:staff-management` — calls `POST /api/admin/staff` without mocked `fetch`, which would create real users in the configured Supabase Auth project (prohibited during automated tests in Stage C).

---

## 5. Known Limitations & Stage D Prerequisites

- Real staff accounts remain unlinked (`supabaseAuthUserId = NULL`) and authenticate via Argon2 until **Stage D** imports their existing Argon2id hashes.
- Once Stage D completes and production auth is verified, **Stage F** will remove the `argon2` dependency and legacy fallback paths.
- Stopping after **Stage C**. Awaiting approval to begin **Stage D**.
