# Phase 2.4 — Backend Security and Integration Testing

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Security review, CSRF proxy hardening, and HTTP integration testing complete)

---

## 1. Security Review Summary

The backend authentication and authorization foundation (Phases 2.1, 2.2, 2.2.1, and 2.3) was audited across password handling, session lifecycle, cookie flags, CSRF/origin validation, RBAC enforcement, API error responses, dependency vulnerabilities, and Cloudflare deployment readiness.

- **Security hardening applied in Phase 2.4:**
  1. Hardened `assertSameOrigin()` (`src/features/auth/csrf.ts`) so forged `X-Forwarded-Host` headers cannot bypass origin checks.
  2. Added `Cache-Control: no-store, no-cache, must-revalidate, private` headers to `POST /api/auth/login` and `POST /api/auth/logout` (matching `GET /api/auth/me`).

---

## 2. Authentication Security Findings (Verified)

- **Password Hashing:** `argon2` (`0.45.2`) with Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- **No Secret Leakage:** Plaintext passwords are never stored or logged; `passwordHash` and `rawToken` are stripped by `toSafeStaffUser()` and never returned in API responses.
- **Safe Failure Handling:** `verifyPassword()` catches malformed hash errors and returns `false`. `authenticateStaffCredentials()` returns an identical generic `401` (`"Invalid email or password."`) for wrong passwords, unknown emails, and inactive accounts.

---

## 3. Session & Cookie Security Findings (Verified)

- **Token Generation & Storage:** 32-byte CSPRNG (`randomBytes(32).toString("base64url")`) tokens; only SHA-256 hex digests (`tokenHash`) are stored in PostgreSQL `staff_sessions`.
- **Lifecycle Isolation:** Verified that multiple simultaneous sessions for the same user work independently, and revoking one session via `POST /api/auth/logout` does not invalidate another active session.
- **Validation Enforcement:** Expired, revoked (`revokedAt !== null`), unknown tokens, and inactive users (`isActive === false`) are rejected with `401`.
- **Cookie Flags:** `lc_staff_session` uses `HttpOnly: true`, `Secure: process.env.NODE_ENV === "production"`, `SameSite: "lax"`, `Path: "/"`, `Max-Age: 43200` (12h, matching DB `expiresAt`), and no `domain` attribute (host-only). Logout clears the cookie (`Max-Age=0`).

---

## 4. CSRF & Origin Validation Findings (Hardened & Verified)

- **Vulnerability Found & Fixed:** The initial `assertSameOrigin()` implementation preferred `x-forwarded-host` over `host` without validation, meaning a client sending both a forged `X-Forwarded-Host: evil.example` and `Origin: https://evil.example` could bypass the check.
- **Fix Applied:** `assertSameOrigin()` now rejects any `X-Forwarded-Host` that does not match either the socket `Host` header or the configured `NEXT_PUBLIC_APP_URL` host.
- **Deployment Behavior:**
  - **Local Development:** `Origin` (`http://localhost:3000`) is compared against `Host` (`localhost:3000`).
  - **Cloudflare Workers:** Cloudflare terminates TLS and sets `Host` (and `NEXT_PUBLIC_APP_URL` matches the public domain), so forged `X-Forwarded-Host` values are rejected.
- **Verified Cases (`tests/security-integration.test.ts`):** Safe methods (`GET`, `HEAD`, `OPTIONS`) pass; same-origin `POST`/`PUT`/`PATCH`/`DELETE` pass; missing `Origin`, invalid `Origin` URL, unexpected `Host`, different `Origin`, and forged `X-Forwarded-Host` all return `403 FORBIDDEN`.

---

## 5. RBAC Findings (Verified)

- `ROLE_POLICIES` and `requireRequestRole()` always load `User.role` from PostgreSQL via `StaffSession -> User`.
- Verified via HTTP integration tests that `x-user-role`, `x-role`, `?role=ADMIN`, and body `{ role: "ADMIN" }` cannot override the database role.
- Unauthenticated/expired/revoked/inactive requests return `401 UNAUTHORIZED`; authenticated users lacking a permitted role return `403 FORBIDDEN`.
- **Note on Future Endpoints:** Business endpoints for menu, tables, table sessions, orders, kitchen, and payments are not yet implemented; their authorization must be verified as each module is built.

---

## 6. Brute-Force Protection (Remaining Limitation — Production Blocker)

- **Current Status:** **Not implemented.** No Redis is installed, and an in-memory `Map` is ineffective in serverless/Cloudflare Workers (`workerd` isolates do not share memory across requests).
- **Recommended PostgreSQL + Edge Design (Future Step):**
  1. Add a lightweight `login_rate_limits` table keyed by SHA-256/HMAC of `(normalized_email, source_ip_subnet)` (avoiding raw IP storage) with `attempts`, `window_expires_at`, and `blocked_until`.
  2. Use atomic PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` within a sliding window (e.g., 5–10 failed attempts per 15 minutes) returning generic `429` or `401` without permanent account lockout.
  3. Pair with **Cloudflare Rate Limiting Rules** at the edge in production.

---

## 7. HTTP Integration Test Scenarios & Results

All 4 test suites executed against real PostgreSQL (`little_canada_dev`) and passed:

- `npm run test:auth` (`tests/auth.test.ts`): **6/6** passed
- `npm run test:auth-api` (`tests/auth-api.test.ts`): **5/5** passed
- `npm run test:rbac` (`tests/authorization.test.ts`): **3/3** passed
- `npm run test:security` (`tests/security-integration.test.ts`): **4/4** passed (CSRF/forged `X-Forwarded-Host`, Flow A/B login & invalid-login + cookie/DB expiry match, Flow C/E logout & multi-session isolation, Flow D `ADMIN`/`STAFF`/`KITCHEN` HTTP RBAC & role spoofing resistance)

---

## 8. Dependency Audit Results (`npm audit`)

- **Result:** `3 high severity vulnerabilities` — all from a single transitive **devDependency** chain: `effect <=3.22.0` (`GHSA-7589-6fvf-x4pw`, ReDoS in `Schema.TemplateLiteral`) -> `@prisma/config` -> `prisma`.
- **Assessment:** `prisma` is a CLI devDependency and is not bundled into the Next.js runtime. `npm audit fix --force` was **not** run because it would downgrade `prisma` to `6.12.0` (breaking change). Zero vulnerabilities exist in runtime dependencies.

---

## 9. Cloudflare Compatibility Status (Unresolved)

- `argon2` (`0.45.2`) relies on a native N-API addon (`node-gyp-build`). Local Node.js tests passing does **not** prove Cloudflare Workers (`workerd`) compatibility.
- **Status:** **Unresolved** until tested with `@opennextjs/cloudflare` in the deployment spike. If native `argon2` fails in Workers, `src/features/auth/password.ts` can be swapped behind its existing interface without changing callers.

---

## 10. Swagger Verification

- Verified in Phase 2.2.1: `/api-docs` and `/api/openapi.json` are enabled in development, disabled (`404`) in production, document `401` and `403` responses, and use `HttpOnly` cookie auth without exposing raw tokens.
- *(Note: Interactive Chrome DevTools clicking remains pending local Chrome remote debugging; live HTTP endpoints were verified directly in Phase 2.2.1.)*

---

## 11. Remaining Security Risks & Production Readiness Checklist

### Remaining Risks
1. **Brute-force login rate limiting** is not yet implemented (production blocker).
2. **`argon2` native addon** compatibility with Cloudflare Workers is unverified.
3. **Future business endpoints** (menu, tables, sessions, orders, kitchen, payments) must enforce `requireRequestRole()` + `assertSameOrigin()` when implemented.

### Production Readiness Checklist
- [x] Argon2id password hashing with safe error handling
- [x] Database-backed SHA-256 hashed session tokens with expiry, revocation, and `isActive` checks
- [x] `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookies & `no-store` auth headers
- [x] `assertSameOrigin()` CSRF protection hardened against forged `X-Forwarded-Host`
- [x] Server-side RBAC (`ROLE_POLICIES`) immune to client role spoofing
- [x] Swagger/OpenAPI disabled in production
- [ ] Login brute-force rate limiting (PostgreSQL + Cloudflare Edge)
- [ ] Cloudflare Workers runtime spike for `argon2` and `@prisma/adapter-pg`
