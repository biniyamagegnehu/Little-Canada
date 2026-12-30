# Phase 22.7.3 — Supabase Auth Migration Architecture & Implementation Plan

**Date:** 2026-12-29  
**Project:** Little Canada  
**Audit Mode:** Strictly read-only (no code, schema, migrations, env, dependencies, Supabase users, or Git state modified)  
**Prerequisites verified:** Phase 22.7.2 live smoke test **PASS** (exact `argon2id` PHC import + `signInWithPassword` + wrong-password rejection + cleanup).  
**Final Verdict:** **READY FOR IMPLEMENTATION**

---

## 1. Executive Summary

Following the live **PASS** in Phase 22.7.2, Little Canada can migrate staff password verification and identity storage to **Supabase Auth** using pure Web `fetch` (zero `@supabase/supabase-js` bloat needed, zero native `argon2` binary!) **without forcing staff password resets** and while preserving 100% of existing HttpOnly cookies, `StaffSession` revocation, CSRF checks, PostgreSQL RBAC, and `AuditLog` continuity.

---

## 2. Final Recommended Architecture

| Layer | Owns | Does NOT Own |
|---|---|---|
| **Supabase Auth (via server-only REST `fetch`)** | Staff auth identities (`auth.users.id` UUID), imported `Argon2id` hashes, future `bcrypt` hashes, credential verification (`token?grant_type=password`), Admin user CRUD (`admin/users`) | Roles, `isActive` authorization decisions, browser cookies, `StaffSession`, audit logs |
| **Little Canada PostgreSQL (Prisma)** | Existing `User.id` CUID (unchanged!), `supabaseAuthUserId String? @unique`, authoritative `role` (`ADMIN`/`STAFF`/`KITCHEN`), `isActive`, `StaffSession`, `PasswordResetToken`, `AuditLog` | Browser-exposed JWTs |
| **Little Canada Backend (Next.js / Workers)** | Calls Supabase Auth **server-side only**, verifies `users.isActive` & `users.role`, issues `lc_staff_session` (`httpOnly: true`, `sameSite: "lax"`, `secure`), enforces `assertSameOrigin()` CSRF, writes `AuditLog` | Native `argon2` hashing |

> **Why pure REST `fetch` instead of `@supabase/supabase-js`?** Smaller bundle for Cloudflare Workers Free (~3 MB compressed limit), zero extra dependencies, zero `httpOnly` cookie conflict with `@supabase/ssr` browser clients, and 100% compatibility with `workerd`.

---

## 3. Session Lifecycle Design

1. **Login (`POST /api/auth/login`):**
   - Look up `users` row by email (`isActive: true`, `supabaseAuthUserId != null`).
   - Verify password via Supabase Auth `POST /auth/v1/token?grant_type=password`.
   - **Never send Supabase `access_token` or `refresh_token` to the browser or persist them.**
   - Best-effort revoke the temporary GoTrue session (`POST /auth/v1/logout?scope=local` with the returned `access_token`) so unused refresh tokens do not accumulate in `auth.sessions`.
   - Create Little Canada `StaffSession` row and set existing `httpOnly: true` `lc_staff_session` cookie (12 h TTL).
2. **Every authenticated request / SSR render:** Unchanged — validates `lc_staff_session` SHA-256 hash against PostgreSQL `StaffSession` + `users.isActive` + `users.role` (with Phase 20 per-request React `cache()`).
3. **Logout (`POST /api/auth/logout`):** Unchanged — revokes `StaffSession.revokedAt` and clears `lc_staff_session` cookie.
4. **Password change / reset / role change / deactivation:**
   - Update password/ban state in Supabase Auth via Admin API.
   - Update `users` row in PostgreSQL.
   - Immediately call `revokeAllUserSessions(userId)` in PostgreSQL (instant revocation on next request!).
   - Write `AuditLog` entry.

---

## 4. Account Lifecycle & Failure Recovery

| Operation | Sequence (Idempotent & Recoverable) |
|---|---|
| **Create staff (ADMIN)** | 1) Check email uniqueness in PostgreSQL. 2) Create user in Supabase Auth Admin API (`email_confirm: true`, `password`). 3) Create `users` row with `supabaseAuthUserId`. 4) If step 3 fails, **compensating delete** the newly created Supabase Auth user. 5) Record `AuditLog`. |
| **Migrate existing staff** | One-time script (`scripts/migrate-staff-to-supabase-auth.ts`): for each `users` row where `supabaseAuthUserId IS NULL` and `passwordHash IS NOT NULL`, check if email already exists in Supabase Auth, otherwise create via `password_hash` (no plaintext password), set `ban_duration: "876000h"` if `!isActive`, save `supabaseAuthUserId`, **keep `passwordHash` temporarily** for rollback. |
| **Role change (ADMIN)** | Update `users.role` in PostgreSQL → `revokeAllUserSessions()` → `AuditLog`. (Supabase Auth does not store authoritative roles.) |
| **Deactivate / Reactivate (ADMIN)** | Update `users.isActive` → if deactivating, `revokeAllUserSessions()` + set Supabase `ban_duration: "876000h"` (if reactivating, `ban_duration: "none"`) → `AuditLog`. |
| **Change password (self)** | Verify current password via Supabase `token?grant_type=password` (+ best-effort logout) → update via Admin `PUT /auth/v1/admin/users/:id` → `revokeAllUserSessions()` → `AuditLog`. |
| **ADMIN forgot-password reset** | Keep existing Brevo email + single-use `PasswordResetToken` + Phase 19 pre-hash check → atomically claim reset token → update password via Admin API → `revokeAllUserSessions()` → `AuditLog`. |
| **Change email (self)** | Verify current password via Supabase → check email uniqueness in PostgreSQL → update Supabase email → update PostgreSQL email (rollback Supabase email if DB fails) → `AuditLog`. |

---

## 5. Exact Database Mapping (Recommended Future Schema Change — Not Applied Yet)

```prisma
model User {
  id                 String   @id @default(cuid()) // UNCHANGED — preserves all FKs
  supabaseAuthUserId String?  @unique              // NEW — UUID from Supabase Auth
  name               String
  email              String   @unique
  passwordHash       String?                       // Made nullable; retained temporarily for rollback
  role               UserRole @default(STAFF)
  isActive           Boolean  @default(true)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
  // All existing relations (staffSessions, openedSessions, closedSessions, recordedPayments, auditLogs, passwordResetTokens) UNCHANGED
}
```

---

## 6. Staged Implementation Plan

1. **Stage A — Schema migration:** Add nullable unique `supabaseAuthUserId`, make `passwordHash` nullable.
2. **Stage B — Auth adapter:** Create `src/features/auth/supabase-auth.ts` (server-only pure Web `fetch`: `verifyPasswordWithSupabase`, `createSupabaseAuthUser`, `updateSupabaseAuthUser`, `deleteSupabaseAuthUser`, `setSupabaseAuthBanStatus`). Update `src/lib/config/env.ts` and `.env.example` with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
3. **Stage C — Wire auth flows:** Update `auth.ts`, `staff-management/service.ts`, `account-settings/service.ts`, and `password-reset.ts` to use `supabase-auth.ts` (with mocked `fetch` DI hooks so existing tests stay fast and deterministic).
4. **Stage D — One-time migration script:** Create `scripts/migrate-staff-to-supabase-auth.ts` (supports `--dry-run`, idempotent skip if already linked, never logs hashes/passwords/keys).
5. **Stage E — Verify & smoke test:** Run full unit/integration test suite + live login/reset/deactivate/reactivate checks on Supabase test project.
6. **Stage F — Remove native `argon2`:** After production verification and sign-off, remove `src/features/auth/password.ts` and uninstall `argon2` from `package.json`, then clear legacy `passwordHash` values in a separate approved cleanup step.

---

## 7. Rollback Strategy

- Retain `users.passwordHash` until after Stage E sign-off.
- Keep migration reversible: if any issue arises during cutover, revert the auth-route commit so logins fall back to existing `passwordHash` verification with zero data loss.

---

## 8. Security & Cloudflare Workers Considerations

- `SUPABASE_SERVICE_ROLE_KEY` must be stored **only** as a Cloudflare Worker Secret — never `NEXT_PUBLIC_*`, never logged, never returned to browsers.
- `supabase-auth.ts` uses only Web standard `fetch` (zero Node.js built-ins, zero native addons, <1 ms local Worker CPU per call).
- Generic `"Invalid email or password."` error responses remain unchanged to prevent account enumeration.
- **Note:** Full Workers runtime compatibility still requires completing OpenNext/Wrangler setup and removing the two `node:fs` `existsSync` calls on the homepage identified in Phase 22.6.

---

## 9. Testing Matrix (Required During Implementation)

- Existing staff login with imported Argon2id hash
- Wrong password rejected (generic 401)
- Inactive staff rejected (`isActive: false` + Supabase ban)
- All 3 roles (`ADMIN`, `STAFF`, `KITCHEN`) preserve exact redirect & RBAC
- `lc_staff_session` HttpOnly cookie, logout, revocation, and CSRF checks
- Self password/email change with current-password check
- ADMIN forgot-password reset via Brevo + single-use token
- ADMIN staff create (with compensating delete on DB failure), role update, deactivate/reactivate, password reset
- `AuditLog` entries preserved for every mutation
- Supabase API timeout/5xx handling (clean error, no crash, no session created)

---

## 10. Unresolved Risks & Assumptions

- Exact timing of Stage F (`argon2` removal) depends on running the real migration against the production Supabase project.
- External `signInWithPassword` adds one HTTPS round-trip (~50–200 ms) to **login/password-change only** — zero impact on normal authenticated requests (which continue validating `lc_staff_session` against PostgreSQL).
- OpenNext/Wrangler setup and homepage `node:fs` cleanup remain separate follow-up tasks from Phase 22.6.

---

## Implementation Risk Closure — Phase 22.7.4

**Review Date:** 2026-12-29  
**Mode:** Strictly read-only — closes open implementation risks before Stage A begins.

### 1. Rollback Strategy (Critical Correction)
The original plan overstated rollback simplicity by implying `users.passwordHash` alone makes reverting always lossless. Actual rollback feasibility by scenario:

| Scenario | Does reverting to old `argon2` `passwordHash` work? | Safe Recovery Path |
|---|---|---|
| Existing staff migrated, **password NOT changed** | **Yes** (same password & hash) | Revert auth route commit |
| Existing staff **changed password** in Supabase Auth | **No** (`passwordHash` is stale!) | Forward-fix on Supabase Auth, OR force password reset after reverting |
| ADMIN **reset** a staff password in Supabase Auth | **No** (`passwordHash` is stale!) | Forward-fix, OR force password reset after reverting |
| **New staff account** created after cutover | **No** (`passwordHash` is `NULL`!) | Forward-fix, OR set new password after reverting |
| Migration **partially failed** on 1 account | **Yes** (account still has `supabaseAuthUserId: null`) | Re-run idempotent script; skip already-linked accounts |

**Revised Rollback Strategy:**
- Treat cutover as **staged with a forward-fix default** once any post-cutover password change/reset/creation occurs.
- Freeze staff password changes and new account creation during the brief cutover window (e.g., 15–30 minutes off-hours).
- Keep the old `argon2` code path available **only outside the Workers bundle** (e.g., in git history/node dev) for emergency off-Worker recovery, never imported in production Workers routes.
- Do **not** run dual-write authentication indefinitely (doubles failure surface and complexity).

### 2. Supabase Admin API Email Change Behavior
- Updating a user's email via the **Admin API** (`PUT /auth/v1/admin/users/:id`) **with `email_confirm: true`** updates the email **immediately** without sending a confirmation link or leaving it in a pending state.
- **Cross-system consistency rule:**
  1. Verify current password via Supabase first.
  2. Check uniqueness in PostgreSQL (`users.email`).
  3. Update Supabase Auth (`{ email: newEmail, email_confirm: true }`).
  4. Update PostgreSQL `users.email`.
  5. **Compensating action:** If PostgreSQL fails after Supabase succeeded, immediately issue a compensating Admin API `PUT` back to `previousEmail` (`email_confirm: true`) and log a warning without exposing secrets. If compensation also fails, log the `userId` for manual reconciliation (PostgreSQL remains authoritative for lookup until reconciled).

### 3. Inactive Account Management
- Verified official Admin API behavior:
  - **Ban:** `PUT /auth/v1/admin/users/:id` with `{ ban_duration: "876000h" }` (~100 years).
  - **Unban:** `PUT /auth/v1/admin/users/:id` with `{ ban_duration: "none" }`.
  - **Create inactive:** Create user with `{ email_confirm: true, ban_duration: "876000h" }` (or immediately ban after creation).
- **PostgreSQL `users.isActive` remains authoritative** for every application request and login check — even if a Supabase ban call transiently fails, `revokeAllUserSessions()` + `users.isActive = false` blocks all Little Canada access immediately.

### 4. Partial Failure & Recovery Matrix

| Operation | If Supabase succeeds & PG fails | If PG succeeds & Supabase fails |
|---|---|---|
| **Create staff** | Compensating `DELETE /auth/v1/admin/users/:id` | N/A (call Supabase first) |
| **Deactivate** | Retry / manual sync (`users.isActive` stays `true` until PG commits) | **Safe:** `users.isActive=false` + `revokeAllUserSessions()` already blocks app; retry Supabase ban |
| **Reactivate** | Retry / manual sync | **Safe:** user still banned at Supabase until retry succeeds |
| **Password change/reset** | Retry / inform user to retry (old `StaffSession` stays valid until PG revokes) | **Safe:** update Supabase first, then revoke all `StaffSession` rows |
| **Email change** | Compensating `PUT` back to `previousEmail` | N/A (call Supabase first) |
| **Role change** | N/A (role lives in PostgreSQL only!) | N/A |

### 5. Temporary Supabase Sessions on Login
- **Confirmed:** `POST /auth/v1/token?grant_type=password` creates a session row in Supabase's `auth.sessions` table on every successful verification.
- **Safeguards:**
  - Never send `access_token` or `refresh_token` to the browser.
  - Never persist provider tokens in PostgreSQL.
  - Issue a **best-effort** `POST /auth/v1/logout?scope=local` with the returned `access_token` immediately after verification.
  - If logout fails, the short-lived token is still discarded in memory and never exposed; GoTrue auto-cleans expired sessions.

### 6. Correction to Workers Compatibility Claims
- **Retracted unverified claim:** Phase 22.7.3 stated `"<1 ms local Worker CPU per call"` — no Workers CPU benchmark has been run yet, so **that figure is removed**.
- **Separated status:**
  - **Web-standard API compatibility:** Pure `fetch` + zero Node built-ins + zero native addons is compatible with the Workers Web API specification.
  - **Next.js / OpenNext compatibility:** Must be verified with `@opennextjs/cloudflare` once configured.
  - **Deployed Workers runtime verification:** Required after deployment to measure real CPU time, latency, and bundle size.

### 7. Updated Final Implementation Readiness Verdict

**CONDITIONALLY READY** — The Supabase Auth migration architecture itself is solid and risk-bounded; before deploying to Cloudflare Workers Free, confirm:
1. A brief off-hours cutover window with frozen password changes/new staff creation.
2. Live Workers verification (`wrangler dev` + deployed Worker) after OpenNext is configured.

---

## 11. Final Verdict (Updated by Phase 22.7.4)

**CONDITIONALLY READY** — Ready to implement **Stages A–D** (schema, adapter, auth wiring, migration script) on dev/test upon approval; complete **Stage E–F** and live Workers runtime verification before production cutover.
