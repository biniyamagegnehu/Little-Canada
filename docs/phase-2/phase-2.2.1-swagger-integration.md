# Phase 2.2.1 — Swagger / OpenAPI Integration

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-01  
**Status:** Complete (Swagger UI & OpenAPI 3.0.3 specification integrated and verified)

---

## 1. Installation & React 19 Compatibility

- **Package Installed:** `swagger-ui-dist` (`5.36.0`)
- **Why `swagger-ui-dist` instead of `swagger-ui-react`:** The project uses React `19.3.0` and Next.js `16.4.6`. `swagger-ui-react` targets older React versions and introduces peer dependency conflicts and legacy lifecycle warnings under React 19. `swagger-ui-dist` has zero React peer dependencies and is mounted cleanly inside a Next.js Client Component (`src/components/shared/swagger-ui-viewer.tsx`) via dynamic import inside `useEffect`.

---

## 2. Configuration & Endpoints

- **Swagger UI Page:** `GET /api-docs` (`src/app/api-docs/page.tsx`)
- **OpenAPI JSON Endpoint:** `GET /api/openapi.json` (`src/app/api/openapi.json/route.ts`)
- **OpenAPI 3.0.3 Specification:** `src/lib/openapi/spec.ts`
- **TypeScript Declaration:** `src/types/swagger-ui-dist.d.ts`

### Documented Endpoints
1. `POST /api/auth/login` — Staff login (`StaffLoginRequest` -> `200 SafeStaffUser` + `Set-Cookie`, `400`, `401`, `403`).
2. `POST /api/auth/logout` — Staff logout (`200 { loggedOut: true }` + cookie clear, `403`).
3. `GET /api/auth/me` — Current authenticated staff user (`200 SafeStaffUser` + `no-store` headers, `401`).

---

## 3. Cookie Authentication & Testing Instructions

- **OpenAPI Security Scheme:** `staffSessionCookie` (`type: "apiKey"`, `in: "cookie"`, `name: "lc_staff_session"`).
- **Important `HttpOnly` Note:** Because `lc_staff_session` is `HttpOnly`, Swagger UI's JavaScript cannot read or manually inject the raw session token.
- **How to test interactively in `/api-docs`:**
  1. Start the dev server (`npm run dev`) and open `http://localhost:3000/api-docs`.
  2. Expand `POST /api/auth/login`, click **Try it out**, enter valid staff credentials, and click **Execute**. The browser stores the `lc_staff_session` `HttpOnly` cookie automatically.
  3. Expand `GET /api/auth/me` and click **Execute**. `SwaggerUiViewer` configures `withCredentials: true` and `requestInterceptor` (`request.credentials = "include"`), so the browser sends the same-origin cookie and `Origin` header automatically.
  4. Expand `POST /api/auth/logout` and click **Execute** to revoke the database session and clear the cookie.
  5. Re-run `GET /api/auth/me` to confirm it returns `401 Unauthorized`.

---

## 4. Security Decisions (Development vs. Production)

- **Disabled in Production:** Both `/api-docs` (`notFound()`) and `/api/openapi.json` (`404`) are disabled when `NODE_ENV === "production"` so internal API documentation is not publicly exposed.
- **No Security Weakening:** `HttpOnly`, `SameSite=Lax`, `Secure` (production), and `assertSameOrigin()` CSRF protections remain unchanged.
- **No Secrets Exposed:** The OpenAPI spec contains no secrets, environment variables, password hashes, or raw tokens.

---

## 5. Verification Results

- **Live HTTP Verification against `http://localhost:3000`:**
  - `GET /api-docs` -> `200` (HTML rendered)
  - `GET /api/openapi.json` -> `200` (`openapi: "3.0.3"`, all 3 auth paths present)
  - `GET /api/auth/me` (unauthenticated) -> `401`
  - `POST /api/auth/login` (invalid password) -> `401` (`"Invalid email or password."`)
  - `POST /api/auth/login` (valid credentials) -> `200` (`Set-Cookie` with `HttpOnly`, safe user JSON)
  - `GET /api/auth/me` (authenticated) -> `200` (`Cache-Control: no-store, no-cache, must-revalidate, private`, safe user JSON)
  - `POST /api/auth/logout` -> `200` (`{ loggedOut: true }`)
  - `GET /api/auth/me` (post-logout) -> `401`
- **Known Limitation:** Automated Chrome DevTools clicking could not attach in this environment because Chrome remote debugging (`DevToolsActivePort`) was not enabled; live HTTP flow was verified directly against `http://localhost:3000` instead.
