# Phase 16 — ADMIN Personal Account Settings

## 1. Existing Business Settings Inspected & Preserved
- Inspected `src/features/business-settings/`, `/api/business-settings`, `/api/admin/business-settings`, `public-footer.tsx`, `contact-hours-section.tsx`, and `src/app/(public)/contact/page.tsx`.
- **Public website preserved untouched:** The `BusinessSettings` Prisma model, `getPublicBusinessSettings()`, `defaults.ts`, and public `GET /api/business-settings` remain intact so Homepage, Visit Us, Contact, and Footer continue displaying Little Canada's real business information without any breakage or data loss.
- **ADMIN UI replaced:** Replaced the **Business Settings** navigation item with **Account Settings** (`/admin/settings`). `/admin/settings/business` now redirects cleanly to `/admin/settings`.

---

## 2. New Account Settings Page (`/admin/settings`)
- Protected by existing `src/app/(staff)/admin/(admin-only)/layout.tsx` (`ROLE_POLICIES.SYSTEM_ADMIN`: `ADMIN` only).
- **Account Information section:** Displays authenticated user's full name, email address, assigned role badge (read-only), and account creation date.
- **Security section:**
  - **Change Email Address** form: Current password, new email, confirm new email, password visibility toggle, inline error/success feedback.
  - **Change Password** form: Current password, new password, confirm new password, password visibility toggle, automatic redirect to `/login` after session revocation.
- Uses existing Little Canada light-mode tokens and reusable UI primitives (`Card`, `Badge`, `Button`, `Input`, `Label`, `Skeleton`, `PageHeader`).

---

## 3. API Endpoints & Security
All endpoints enforce `requireRequestRole(request, ROLE_POLICIES.SYSTEM_ADMIN)` (`401` unauth, `403` `STAFF`/`KITCHEN`). Account identity is always derived from the authenticated session (`actor.id`) — arbitrary `userId` values in request bodies are ignored.

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/admin/account` | `GET` | Return current authenticated ADMIN's profile (no `passwordHash`) |
| `/api/admin/account/email` | `PATCH` | Verify current password (Argon2id), validate email & match, reject duplicates (`409`), update email, write `AuditLog` (`ACCOUNT_EMAIL_CHANGED`) |
| `/api/admin/account/password` | `POST` | Verify current password (Argon2id), enforce password strength & match, hash with Argon2id, revoke **all** active sessions (`revokeAllUserSessions`), clear session cookie, write `AuditLog` (`ACCOUNT_PASSWORD_CHANGED`) |

- State-changing endpoints enforce `assertSameOrigin(request)` CSRF protection.
- Existing `StaffSession` validation ensures revoked sessions immediately lose access to protected routes and APIs.

---

## 4. Files Created / Modified
- **Created:**
  - `src/features/account-settings/types.ts`
  - `src/features/account-settings/schemas.ts`
  - `src/features/account-settings/service.ts`
  - `src/features/account-settings/account-client.ts`
  - `src/features/account-settings/components/account-settings-manager.tsx`
  - `src/app/api/admin/account/route.ts`
  - `src/app/api/admin/account/email/route.ts`
  - `src/app/api/admin/account/password/route.ts`
  - `src/app/(staff)/admin/(admin-only)/settings/page.tsx`
  - `tests/account-settings.test.ts`
  - `docs/phase-16-admin-account-settings.md`
- **Modified:**
  - `src/app/(staff)/admin/(admin-only)/settings/business/page.tsx` — Redirects to `/admin/settings`.
  - `src/features/auth/navigation.ts` — Replaced `Business Settings` with `Account Settings` (`/admin/settings`).
  - `src/components/shared/staff-shell.tsx` — Added settings icon for `/admin/settings` and updated Admin's mobile **More** sheet link.
  - `package.json` — Added `test:account-settings` script.
  - `tests/staff-navigation.test.ts` — Updated expected `ADMIN` nav label to `"Account Settings"`.

---

## 5. Requirement Classification
| Requirement | Status | Notes |
|---|---|---|
| Rename ADMIN nav to `Account Settings` (`/admin/settings`) | **IMPLEMENTED** | Desktop sidebar + mobile **More** sheet + settings icon |
| View own account info (name, email, role, createdAt) | **IMPLEMENTED** | Role is read-only |
| Change own email with password verification | **IMPLEMENTED** | Checks format, match, uniqueness, `AuditLog` |
| Change own password & revoke active sessions | **IMPLEMENTED** | Argon2id hash, clears cookie, redirects to `/login` |
| Email verification link on email change | **NOT IMPLEMENTED** | No email delivery provider configured in project |
| Public business info preserved | **IMPLEMENTED** | `BusinessSettings` model & public components intact |
| Unauthorized role protection (`401`/`403`) | **IMPLEMENTED** | Verified by `tests/account-settings.test.ts` |

---

## 6. Test Results
- `npx tsc --noEmit` — **Passed** (`exit 0`)
- `npm run lint` — **Passed** (`exit 0`)
- `npm run test:account-settings` (live PostgreSQL) — **verified below**
- `npm run test:nav` (live PostgreSQL) — **verified below**
- `npm run test:business-settings` (live PostgreSQL) — **verified below**
