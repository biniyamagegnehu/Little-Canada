# Phase 2.7 — Authentication Integration Testing and Documentation

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Phase 2 Complete (Backend auth, APIs, Swagger, RBAC, staff login UI, protected layouts, and E2E integration tests verified)

---

## 1. Authentication Architecture

Authentication applies strictly to café staff (`ADMIN`, `STAFF`, `KITCHEN`). Customers order via table QR tokens without accounts.

- **Password Security (`src/features/auth/password.ts`):** Argon2id (`argon2@0.45.2`) with OWASP-recommended parameters (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- **Session Store (`src/features/auth/session.ts`):** Database-backed `StaffSession` records in PostgreSQL storing only SHA-256 hex digests (`tokenHash`) of 256-bit CSPRNG tokens.
- **Cookie Layer (`src/features/auth/cookies.ts`):** `HttpOnly` `lc_staff_session` cookie (`12h` TTL).
- **Server-Only Isolation:** Core auth modules import `server-only`; pure types (`types.ts`), Zod schemas (`schemas.ts`), and navigation config (`navigation.ts`) remain safe for shared/client imports.

---

## 2. Staff Roles & Authorization Policies

Defined in `src/features/auth/permissions.ts` (`ROLE_POLICIES`):

| Policy Key | `ADMIN` | `STAFF` | `KITCHEN` |
|---|---|---|---|
| `ALL_STAFF` | Yes | Yes | Yes |
| `TABLES_AND_SESSIONS` | Yes | Yes | No |
| `ORDERS_VIEW` | Yes | Yes | Yes |
| `KITCHEN_OPERATIONS` | Yes | No | Yes |
| `PAYMENTS_AND_CLOSING` | Yes | Yes | No |
| `MENU_MANAGEMENT` | Yes | No | No |
| `STAFF_MANAGEMENT` | Yes | No | No |
| `REPORTS_VIEW` | Yes | No | No |
| `SYSTEM_ADMIN` | Yes | No | No |

---

## 3. Login & Logout Flow

1. Unauthenticated user visits `/login` (`src/app/(auth)/login/page.tsx`).
2. `StaffLoginForm` validates email/password client-side (`validateLoginFields`) and submits `POST /api/auth/login` with `credentials: "same-origin"`.
3. Backend verifies same-origin (`assertSameOrigin`), validates body (`staffLoginSchema`), verifies Argon2id password (`authenticateStaffCredentials`), creates a `StaffSession`, and sets the `lc_staff_session` `HttpOnly` cookie.
4. Frontend verifies the session via `GET /api/auth/me` and redirects to `getRoleHomeRoute(user.role)` (`/admin`, `/staff`, or `/kitchen`).
5. Visiting `/login` while already authenticated redirects server-side via `redirectIfAuthenticated()`.
6. Clicking **Sign out** in `StaffShell` calls `POST /api/auth/logout`, revokes the DB `StaffSession`, clears the cookie (`Max-Age=0`), and redirects to `/login`.

---

## 4. Session Creation, Validation, Expiration & Revocation

- **Creation:** 32-byte `randomBytes` (`base64url`), hashed via SHA-256 into `staff_sessions.tokenHash`, `expiresAt = now + 12h`.
- **Validation (`validateStaffSession`):** Rejects unknown tokens, `revokedAt !== null`, `expiresAt <= now`, and `user.isActive === false`.
- **Multi-Session Support:** Users can hold multiple concurrent sessions; logging out one session revokes only that session's `tokenHash`.

---

## 5. Cookie Security Configuration

- **Name:** `lc_staff_session`
- **Flags:** `httpOnly: true`, `secure: process.env.NODE_ENV === "production"`, `sameSite: "lax"`, `path: "/"`, `maxAge: 43200`, host-only (no `domain`).
- Never stored in `localStorage` or `sessionStorage`; never returned in JSON responses.

---

## 6. CSRF Protection

- `assertSameOrigin()` (`src/features/auth/csrf.ts`) enforces same-origin on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
- Rejects missing `Origin`, invalid `Origin` URLs, unexpected `Host` headers, cross-origin `Origin` values, and forged `X-Forwarded-Host` headers that do not match `Host` or `NEXT_PUBLIC_APP_URL`.

---

## 7. Authentication API Endpoints

- `POST /api/auth/login` — Authenticates credentials, sets cookie, returns `{ user: { id, name, email, role } }` with `Cache-Control: no-store`.
- `POST /api/auth/logout` — Revokes DB session, clears cookie, returns `{ loggedOut: true }` with `Cache-Control: no-store`.
- `GET /api/auth/me` — Protected via `requireRequestAuth(request)`; returns `{ user: { id, name, email, role } }` or `401` with `Cache-Control: no-store`.
- OpenAPI 3.0.3 spec at `/api/openapi.json` and Swagger UI at `/api-docs` (disabled in production).

---

## 8. Role-Based Route Protection

Protected via `ProtectedRoleLayout` (`src/components/shared/protected-role-layout.tsx`) using `await connection()` + `requirePageRole()` inside `<Suspense>`:

- `/admin/*` → `ADMIN` only
- `/staff/*` → `ADMIN`, `STAFF`
- `/kitchen/*` → `ADMIN`, `KITCHEN`

Unauthenticated/expired/revoked/inactive requests redirect to `/login`; authenticated users lacking a permitted role render `AccessDeniedCard` (`403`) without rendering protected content.

---

## 9. Role-Based Navigation

Defined in `src/features/auth/navigation.ts` and rendered by `StaffShell` (Canadian red `#D80621` & white `#FFFFFF` palette, desktop sidebar + accessible mobile drawer):

- **`ADMIN`:** Overview (`/admin`), Menu Management, Tables, Table Sessions, Payments, Reports, Staff Management (plus links to `/staff` and `/kitchen`).
- **`STAFF`:** Overview (`/staff`), Tables, Table Sessions, Payments.
- **`KITCHEN`:** Kitchen Orders (`/kitchen`).

---

## 10. Test Strategy & Commands

All scripts defined in `package.json`:

- `npm run test:auth` — `tests/auth.test.ts` (Argon2id, tokens, sessions, RBAC, schemas, CSRF)
- `npm run test:auth-api` — `tests/auth-api.test.ts` (Login, logout, `/api/auth/me` Route Handlers)
- `npm run test:rbac` — `tests/authorization.test.ts` (Role matrix & spoofing resistance)
- `npm run test:security` — `tests/security-integration.test.ts` (CSRF proxy hardening, multi-session isolation, Flows A–E)
- `npm run test:login-ui` — `tests/login-ui.test.ts` (Login UI rendering, validation, API integration, network failure)
- `npm run test:nav` — `tests/staff-navigation.test.ts` (Protected route redirects, role boundaries, nav items, `StaffShell`)
- `npm run test:e2e-auth` — `tests/e2e-auth-flow.test.ts` (Full 11-step E2E flow for `ADMIN`, `STAFF`, and `KITCHEN`)

---

## 11. Actual Test Results

- `npm run test:auth`: **6/6** passed (`0` failed, `0` skipped)
- `npm run test:auth-api`: **5/5** passed (`0` failed, `0` skipped)
- `npm run test:rbac`: **3/3** passed (`0` failed, `0` skipped)
- `npm run test:security`: **4/4** passed (`0` failed, `0` skipped)
- `npm run test:login-ui`: **5/5** passed (`0` failed, `0` skipped)
- `npm run test:nav`: **5/5** passed (`0` failed, `0` skipped)
- `npm run test:e2e-auth`: **3/3** passed (`0` failed, `0` skipped)
- **Total:** **31/31** tests passed across 7 test suites.

---

## 12. Security Review Findings

- Forged `X-Forwarded-Host` vulnerability in `assertSameOrigin()` was identified and fixed in Phase 2.4.
- `Cache-Control: no-store` headers enforced across `/api/auth/login`, `/api/auth/logout`, and `/api/auth/me`.
- `npm audit` (Phase 2.4): 3 high-severity findings in transitive devDependency `effect <=3.22.0` (`GHSA-7589-6fvf-x4pw`) via `prisma` CLI only; zero runtime dependency vulnerabilities.

---

## 13. Remaining Production Blockers

1. **Login Brute-Force Rate Limiting (Unresolved):** Not yet implemented (no Redis installed; planned via PostgreSQL atomic sliding-window tracking + Cloudflare Edge Rate Limiting Rules before production launch).
2. **Argon2 Native N-API Compatibility with Cloudflare Workers (Unresolved):** `argon2@0.45.2` uses a native addon; compatibility with `@opennextjs/cloudflare` / `workerd` remains unverified until the Cloudflare deployment spike.
3. **Cloudflare Workers Runtime Verification (Unresolved):** Production deployment with OpenNext + `@prisma/adapter-pg` + Supabase Transaction Pooler (`:6543?pgbouncer=true`) has not yet been tested in `workerd`.

---

## 14. Running & Testing Authentication Locally

1. Ensure local PostgreSQL `18.6` is running on `localhost:5432` (`little_canada_dev`) and `.env.local` has `DATABASE_URL` and `DIRECT_URL`.
2. Start the dev server:
   ```bash
   npm run dev
   ```
3. Visit `http://localhost:3000/login` (or `http://localhost:3000/api-docs` for Swagger UI).
4. Run all verification checks:
   ```bash
   npx next typegen && npx tsc --noEmit && npm run lint
   npm run test:auth && npm run test:auth-api && npm run test:rbac && npm run test:security && npm run test:login-ui && npm run test:nav && npm run test:e2e-auth
   npm run build
   ```
