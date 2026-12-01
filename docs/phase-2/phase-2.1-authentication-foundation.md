# Phase 2.1 — Backend Authentication Foundation

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-01  
**Status:** Complete (Backend auth foundation implemented and tested; login UI and Route Handlers deferred to Phase 2.2)

---

## 1. Authentication Architecture

Authentication applies **only to staff** (`ADMIN`, `STAFF`, `KITCHEN`). Customers order via table QR tokens and do not have accounts.

All backend authentication modules live under `src/features/auth/` and are protected from accidental client-bundle imports using Next.js's `server-only` marker package (except `types.ts` and `schemas.ts`, which contain only pure TypeScript types and Zod schemas):

- `src/features/auth/types.ts` — Safe `AuthenticatedStaffUser`, `CreatedStaffSession`, and `ValidatedStaffSession` contracts (never includes `passwordHash`).
- `src/features/auth/schemas.ts` — Zod validation schemas (`emailSchema`, `passwordSchema`, `staffLoginSchema`).
- `src/features/auth/password.ts` — Argon2id hashing and verification (`hashPassword`, `verifyPassword`).
- `src/features/auth/cookies.ts` — Next.js App Router `cookies()` helpers and secure cookie options.
- `src/features/auth/session.ts` — Database-backed `StaffSession` lifecycle (`createStaffSession`, `validateStaffSession`, `revokeStaffSessionByToken`, `revokeStaffSessionById`, `revokeAllUserSessions`).
- `src/features/auth/auth.ts` — Credential authentication and server-side RBAC (`authenticateStaffCredentials`, `getCurrentUser`, `requireAuth`, `hasRole`, `requireRole`, `assertRole`).
- `src/features/auth/csrf.ts` — Same-origin verification helper (`assertSameOrigin`) for state-changing authenticated Route Handlers.

No database schema changes or migrations were required; the existing `User` and `StaffSession` models from Phase 1.3 already include all required fields and indexes.

---

## 2. Password Hashing Strategy

- **Library:** `argon2` (`0.45.2`) using **Argon2id** (`argon2.argon2id`).
- **Parameters:** `memoryCost: 19456` (19 MiB), `timeCost: 2`, `parallelism: 1` (aligned with OWASP Password Storage Cheat Sheet recommendations).
- **Safeguards:**
  - Plaintext passwords are never stored, returned in API responses, or logged.
  - `verifyPassword()` catches malformed hash errors and returns `false` safely.
  - `passwordSchema` allows up to 128 characters without overly strict composition rules that would reject existing valid passwords.

---

## 3. Session Lifecycle

- **Token Generation:** `generateSessionToken()` generates 32 cryptographically random bytes (`256` bits) encoded as `base64url`.
- **Storage:** Only the SHA-256 hex digest (`hashSessionToken()`) is persisted in `StaffSession.tokenHash`. Raw tokens are never stored in the database, returned in JSON responses, or logged.
- **Lifetime:** **12 hours** (`SESSION_TTL_SECONDS = 43200`), sized to cover a full café shift without interrupting service while limiting stale session exposure.
- **Validation:** `validateStaffSession()` hashes the cookie token, looks up `StaffSession` by `tokenHash`, and rejects the session if:
  - No matching record exists
  - `revokedAt !== null`
  - `expiresAt <= now`
  - `user.isActive === false`
- **Revocation:** Supports single-session revocation (`revokeStaffSessionByToken`, `revokeStaffSessionById`) for logout and bulk revocation (`revokeAllUserSessions`) for account deactivation or password rotation.

---

## 4. Cookie Configuration

Configured in `src/features/auth/cookies.ts` using Next.js App Router `await cookies()`:

| Option | Value | Purpose |
|---|---|---|
| Name | `lc_staff_session` | Dedicated staff session cookie |
| `httpOnly` | `true` | Blocks browser JavaScript (`document.cookie`) access |
| `secure` | `process.env.NODE_ENV === "production"` | Enforces HTTPS-only transmission in production while allowing `http://localhost` locally |
| `sameSite` | `"lax"` | Allows top-level navigation to staff routes while blocking cross-site `POST` cookie transmission |
| `path` | `"/"` | Available across app routes and `/api/*` |
| `maxAge` | `43200` (12 hours) | Matches database `expiresAt` |
| `domain` | Omitted | Host-only cookie (narrowest scope) |

Tokens are never stored in `localStorage` or `sessionStorage`.

---

## 5. Authorization Design

- Database-backed role checks (`ADMIN`, `STAFF`, `KITCHEN`) via `getCurrentUser()`, `requireAuth()`, `hasRole()`, `requireRole()`, and `assertRole()`.
- Roles are always loaded from `StaffSession -> User` in PostgreSQL, never trusted from client payloads or headers.
- Unauthenticated requests throw `AppError("Authentication required.", "UNAUTHORIZED", 401)`.
- Authenticated users lacking a permitted role throw `AppError("You do not have permission to perform this action.", "FORBIDDEN", 403)`.

---

## 6. Security Decisions & Mitigations

- **Generic Invalid-Credentials Errors:** `authenticateStaffCredentials()` returns `"Invalid email or password."` (`401`) for unknown emails, inactive users, and wrong passwords alike to prevent account enumeration.
- **CSRF Protection:** `SameSite=Lax` cookies reduce CSRF surface but do not eliminate all CSRF vectors (e.g., same-site subdomain attacks or top-level GETs if misused). `assertSameOrigin()` in `src/features/auth/csrf.ts` verifies `Origin` against `Host` / `X-Forwarded-Host` on all state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Brute-Force Rate Limiting (Limitation & Plan):** Redis is not installed in this stack. Without an external rate limiter, login brute-force protection is not yet active in Phase 2.1. Recommended next-step approaches:
  1. A lightweight PostgreSQL-backed `LoginAttempt` / IP+email sliding-window counter or exponential backoff in Phase 2.2, and/or
  2. Cloudflare Rate Limiting Rules at the edge when deployed to Cloudflare Workers.

---

## 7. Test Results

Executed `npm run test:auth` (`tsx --conditions=react-server --test --env-file-if-exists=.env.local tests/auth.test.ts`):

- **6/6 tests passed, 0 failed, 0 skipped**:
  1. Argon2id password hashing, verification, wrong-password rejection, malformed hash handling
  2. CSPRNG session token generation & deterministic SHA-256 token hashing
  3. Database-backed session creation, validation (without `passwordHash`), missing/revoked/expired rejection, and inactive user rejection
  4. `authenticateStaffCredentials()` email normalization, generic `401` error on invalid password or missing email
  5. Role-based authorization (`hasRole`, `assertRole` success, `403 FORBIDDEN`, `401 UNAUTHORIZED`)
  6. `staffLoginSchema` normalization/validation, `getSessionCookieOptions()`, and `assertSameOrigin()` same-origin/cross-origin checks

---

## 8. Known Limitations

1. **Login Brute-Force Rate Limiting:** Not yet implemented (see Section 6).
2. **Cloudflare Workers Compatibility for `argon2`:** `argon2` uses a native N-API addon (`node-gyp-build`). Before deploying to Cloudflare Workers, verify whether `argon2` is supported under OpenNext/Workers `nodejs_compat` or replace `password.ts` behind its existing interface with a pure-JS/WebCrypto-compatible implementation (such as `@noble/hashes` Argon2id or Node `crypto.scrypt`). Because hashing is isolated in `src/features/auth/password.ts`, swapping implementations later requires zero changes to callers.

---

## 9. Next Implementation Step

Proceed to **Phase 2.2**: Implement staff authentication Route Handlers (`POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`) using `assertSameOrigin`, `staffLoginSchema`, `authenticateStaffCredentials`, `createStaffSession`, and `setSessionCookie`, along with the staff login UI.
