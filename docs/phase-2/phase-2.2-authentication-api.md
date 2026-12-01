# Phase 2.2 — Staff Authentication API

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-01  
**Status:** Complete (Backend Route Handlers implemented and tested; login UI deferred to Phase 2.3)

---

## 1. Implemented Endpoints

1. `POST /api/auth/login` — `src/app/api/auth/login/route.ts`
2. `POST /api/auth/logout` — `src/app/api/auth/logout/route.ts`
3. `GET /api/auth/me` — `src/app/api/auth/me/route.ts`

---

## 2. Request & Response Examples

### `POST /api/auth/login`

- **Request:**
  ```json
  {
    "email": "staff@littlecanada.ca",
    "password": "your-password"
  }
  ```
- **Success (`200 OK`):** Sets `lc_staff_session` `HttpOnly` cookie and returns:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "cm...",
        "name": "Staff Name",
        "email": "staff@littlecanada.ca",
        "role": "STAFF"
      }
    }
  }
  ```
- **Invalid Credentials (`401 Unauthorized`):** Identical response for wrong password, unknown email, or inactive user:
  ```json
  {
    "success": false,
    "error": {
      "code": "UNAUTHORIZED",
      "message": "Invalid email or password."
    }
  }
  ```
- **Validation Error / Malformed JSON (`400 Bad Request`):** `VALIDATION_ERROR` (for schema failures) or `BAD_REQUEST` (for invalid JSON).
- **Cross-Origin Request (`403 Forbidden`):** `FORBIDDEN` when `Origin` does not match `Host`.

---

### `POST /api/auth/logout`

- **Request:** Empty body; reads `lc_staff_session` cookie if present.
- **Success (`200 OK`):** Revokes the database `StaffSession` (if present and active), clears `lc_staff_session` (`Max-Age=0`), and returns:
  ```json
  {
    "success": true,
    "data": {
      "loggedOut": true
    }
  }
  ```
  Safe to call when no cookie is present or when the session is already expired/revoked.
- **Cross-Origin Request (`403 Forbidden`):** `FORBIDDEN`.

---

### `GET /api/auth/me`

- **Request:** Reads `lc_staff_session` cookie via `getCurrentUser()`.
- **Success (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "cm...",
        "name": "Staff Name",
        "email": "staff@littlecanada.ca",
        "role": "STAFF"
      }
    }
  }
  ```
- **Unauthenticated / Expired / Revoked (`401 Unauthorized`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "UNAUTHORIZED",
      "message": "Authentication required."
    }
  }
  ```
- **Response Headers:** `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Vary: Cookie`.

---

## 3. Cookie Behavior & Authentication Flow

1. Client submits credentials to `POST /api/auth/login`.
2. Server verifies same-origin (`assertSameOrigin`), parses JSON safely, validates with `staffLoginSchema`, and authenticates via `authenticateStaffCredentials()` (Argon2id).
3. `createStaffSession()` generates a 256-bit CSPRNG token, stores its SHA-256 hash in `staff_sessions`, and sets the raw token in `lc_staff_session` (`HttpOnly: true`, `Secure` in production, `SameSite: lax`, `Path: /`, 12-hour `maxAge`).
4. Subsequent requests to `GET /api/auth/me` validate the cookie token against `staff_sessions` and `users.isActive` without trusting any client-supplied user ID or role.
5. `POST /api/auth/logout` verifies same-origin, revokes the DB session (`revokedAt`), and clears the cookie.

---

## 4. Security Measures

- `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (production) session cookies; no `localStorage`/`sessionStorage`.
- `assertSameOrigin()` protects `POST /api/auth/login` and `POST /api/auth/logout` against cross-origin CSRF.
- `toSafeStaffUser()` restricts responses to `{ id, name, email, role }`; `passwordHash` and `rawToken` are never returned.
- `handleApiError()` returns a generic `"Internal server error."` for unexpected 500s so SQL errors or stack traces are never leaked.
- `GET /api/auth/me` sets `Cache-Control: no-store` headers.

---

## 5. Tests & Results

- `npm run test:auth` (`tests/auth.test.ts`): **6/6** passed.
- `npm run test:auth-api` (`tests/auth-api.test.ts`): **5/5** passed (database-backed tests against `little_canada_dev` covering login, cookie flags, generic `401`s, `400` malformed JSON/validation, `403` cross-origin, `/api/auth/me` valid/missing/expired/revoked + no-cache headers, and `/api/auth/logout` revocation + cookie clearing).

---

## 6. Known Limitations

1. **Brute-Force Rate Limiting Not Yet Implemented:** Login brute-force rate limiting is not implemented in Phase 2.2 (no Redis is installed; planned via PostgreSQL-backed tracking or Cloudflare edge rate limiting in a later step).
2. **Cloudflare Workers Argon2 Compatibility:** `argon2` uses a native N-API addon (`node-gyp-build`). Its compatibility with Cloudflare Workers (`nodejs_compat`) still requires verification during the deployment spike.
