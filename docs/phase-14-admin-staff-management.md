# Phase 14 — ADMIN Staff Account Management

## 1. Architecture Inspected
- **Database (`prisma/schema.prisma`):** Reused existing `User`, `UserRole` (`ADMIN`, `STAFF`, `KITCHEN`), `StaffSession`, and `AuditLog` models. **No Prisma schema changes or migrations were required.**
- **Authentication & Sessions:**
  - `src/features/auth/password.ts` — Argon2id (`hashPassword` / `verifyPassword`).
  - `src/features/auth/session.ts` — PostgreSQL-backed sessions with `validateStaffSession` (rejects expired, revoked, and inactive users) and `revokeAllUserSessions`.
  - `src/features/auth/permissions.ts` — Reused existing `ROLE_POLICIES.STAFF_MANAGEMENT` (`["ADMIN"]`).
  - `src/features/auth/auth.ts` — `requireRequestRole(request, ROLE_POLICIES.STAFF_MANAGEMENT)`.
- **Navigation & Layouts:** Reused `src/app/(staff)/admin/(admin-only)/layout.tsx` (`SYSTEM_ADMIN`), `ADMIN_NAV_ITEMS`, and `StaffShell` (including Admin's mobile **More** sheet).

---

## 2. Features Implemented
- **Admin Staff Management Page (`/admin/staff`):**
  - Real database-backed overview stats: Total, Active, Inactive, `STAFF`, and `KITCHEN`.
  - Search by name or email, filter by role (`STAFF` / `KITCHEN`), filter by status (`Active` / `Inactive`), pagination, loading skeletons, empty state, and error/retry state.
  - **Create Account Dialog:** Full name, email, role (`STAFF` or `KITCHEN` only), password, confirm password.
  - **Edit Account Dialog:** Update name, email, and role (`STAFF` ↔ `KITCHEN`). Role changes immediately revoke all active sessions for that user.
  - **Activate / Deactivate Confirmation Dialog:** Soft deactivation preserves orders, payments, and audit history; revokes all active sessions immediately and prevents login until reactivated. Self-deactivation is blocked server-side.
  - **Admin-Initiated Password Reset Dialog:** Sets a new validated password hashed with Argon2id and revokes all active sessions. Never exposes existing passwords.
- **Navigation:** Added **Staff Accounts** (`/admin/staff`) under `Administration` in `ADMIN_NAV_ITEMS` and in Admin's mobile **More** sheet. Hidden from `STAFF` and `KITCHEN`.

---

## 3. API Endpoints Added
All endpoints enforce `ROLE_POLICIES.STAFF_MANAGEMENT` (`["ADMIN"]`); all mutations enforce `assertSameOrigin(request)`.

| Endpoint | Method | Behavior |
|---|---|---|
| `/api/admin/staff` | `GET` | List `STAFF`/`KITCHEN` accounts with search, role/status filters, pagination, and real DB stats (excludes `ADMIN` accounts and `passwordHash`) |
| `/api/admin/staff` | `POST` | Create `STAFF` or `KITCHEN` account (Argon2id hash, duplicate email → `409`, `ADMIN` role → `400`, audit log) |
| `/api/admin/staff/[id]` | `GET` | Retrieve single manageable staff account (`ADMIN` targets → `403`, missing → `404`) |
| `/api/admin/staff/[id]` | `PATCH` | Update name, email, or role (`STAFF`/`KITCHEN`); revokes active sessions on role change; audit log |
| `/api/admin/staff/[id]/status` | `PATCH` | Activate/deactivate account; blocks self-deactivation (`400`); revokes active sessions on deactivation; audit log |
| `/api/admin/staff/[id]/reset-password` | `POST` | Admin-initiated password reset; hashes with Argon2id; revokes active sessions; audit log |

---

## 4. Database Changes
- **None.** Existing `User`, `StaffSession`, and `AuditLog` tables fully support all staff management, session revocation, and audit logging requirements.

---

## 5. Password Reset Approach & Limitations
- No email delivery service is configured in the project.
- Implemented an **ADMIN-initiated password reset** (`POST /api/admin/staff/[id]/reset-password`): the admin enters and confirms a new password (min 8 chars with letter and number), which is hashed with Argon2id and immediately invalidates all active sessions for that staff member.
- Existing passwords and hashes are never retrieved, logged, or returned by any API.
- **Limitation:** Email-based self-service single-use reset links are **NOT IMPLEMENTED** because no SMTP/email provider is configured.

---

## 6. Security Measures
- Every endpoint requires `ADMIN` via `requireRequestRole(request, ROLE_POLICIES.STAFF_MANAGEMENT)` (`401` unauth, `403` for `STAFF`/`KITCHEN`).
- `manageableRoleSchema` strictly accepts `"STAFF" | "KITCHEN"`, preventing privilege escalation to `ADMIN`.
- Existing `ADMIN` accounts cannot be modified, deactivated, or reset through `/api/admin/staff/*`.
- Self-deactivation is explicitly rejected (`400`).
- `STAFF_SELECT` omits `passwordHash` from every query and response.
- Active sessions are revoked immediately on role change, deactivation, and password reset.
- State-changing endpoints enforce `assertSameOrigin` CSRF protection and record `AuditLog` entries.

---

## 7. Files Created / Modified
- **Created:**
  - `src/features/staff-management/types.ts`
  - `src/features/staff-management/schemas.ts`
  - `src/features/staff-management/service.ts`
  - `src/features/staff-management/staff-client.ts`
  - `src/features/staff-management/components/staff-manager.tsx`
  - `src/app/api/admin/staff/route.ts`
  - `src/app/api/admin/staff/[id]/route.ts`
  - `src/app/api/admin/staff/[id]/status/route.ts`
  - `src/app/api/admin/staff/[id]/reset-password/route.ts`
  - `src/app/(staff)/admin/(admin-only)/staff/page.tsx`
  - `tests/staff-management.test.ts`
  - `docs/phase-14-admin-staff-management.md`
- **Modified:**
  - `src/features/auth/navigation.ts` — Added `Staff Accounts` (`/admin/staff`) to `ADMIN_NAV_ITEMS`.
  - `src/components/shared/staff-shell.tsx` — Added `/admin/staff` link to Admin's mobile **More** sheet.
  - `package.json` — Added `test:staff-management` script.
  - `tests/staff-navigation.test.ts` — Added `"Staff Accounts"` to expected `ADMIN` nav labels.

---

## 8. Requirement Classification
| Requirement | Status | Notes |
|---|---|---|
| `/admin/staff` overview with real DB stats | **IMPLEMENTED** | Total, Active, Inactive, STAFF, KITCHEN |
| Search & filter by name/email, role, status | **IMPLEMENTED** | Server-side query filtering + pagination |
| Create `STAFF` and `KITCHEN` accounts | **IMPLEMENTED** | Validated, Argon2id hashed, `ADMIN` rejected |
| Edit name, email, role (`STAFF` ↔ `KITCHEN`) | **IMPLEMENTED** | Role change revokes active sessions |
| Activate / deactivate with confirmation | **IMPLEMENTED** | Blocks self-deactivation, revokes sessions, blocks login |
| Admin-initiated password reset | **IMPLEMENTED** | Revokes active sessions; never exposes stored passwords |
| Email self-service reset link | **NOT IMPLEMENTED** | No email provider configured in project |
| ADMIN-only backend & UI authorization | **IMPLEMENTED** | `401` unauth, `403` for `STAFF`/`KITCHEN` |
| Audit logging for account lifecycle events | **IMPLEMENTED** | Writes `STAFF_ACCOUNT_*` / `STAFF_PASSWORD_RESET` to `AuditLog` |

---

## 9. Automated Test Results
| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Passed** (`exit 0`) |
| `npm run lint` | **Passed** (`exit 0`) |
| `npm run test:staff-management` (live PostgreSQL) | **Passed** (`3/3`) |
| `npm run test:nav` (live PostgreSQL) | **Passed** (`5/5` — verified after updating expected `ADMIN` nav label list) |
| `npm run test:tables` (live PostgreSQL) | **Passed** (`4/4`) |
