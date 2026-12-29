# Phase 17 — ADMIN Forgot Password & ETB Currency Implementation

## 1. Feature 1: ADMIN Forgot Password
### Architecture & Security
- **Database (`prisma/schema.prisma`):** Added minimal `PasswordResetToken` model (`password_reset_tokens` table) storing `userId`, `tokenHash` (SHA-256 hex, unique), `expiresAt`, and `usedAt`. Applied non-destructively via `npx prisma db push` and regenerated Prisma Client (`7.10.1`).
- **Token security (`src/features/auth/password-reset.ts`):**
  - Generates 32-byte CSPRNG tokens (`base64url`).
  - Stores **only** SHA-256 hash (`hashResetToken`).
  - 30-minute expiry (`RESET_TOKEN_TTL_MINUTES = 30`).
  - Invalidates previous unused tokens when a new request is issued.
  - Strictly **ADMIN-only** (`user.role === "ADMIN" && user.isActive`).
  - Generic response for unknown, inactive, and non-ADMIN emails (no email enumeration).
  - Rate-limited per IP and per email (5 requests per 15-minute window → `429`).
  - Atomic single-use redemption (`updateMany` where `usedAt: null` and `expiresAt > now` inside `prisma.$transaction`).
  - Hashes new password with existing **Argon2id** (`hashPassword`).
  - Revokes **all** existing staff sessions (`revokeAllUserSessions`) after successful reset.
  - Records `ADMIN_PASSWORD_RESET_REQUESTED` and `ADMIN_PASSWORD_RESET_COMPLETED` in `AuditLog`.
- **API Endpoints:**
  - `POST /api/auth/forgot-password` (`assertSameOrigin`, rate-limited, returns honest `emailConfigured` / `emailSent` without leaking account existence).
  - `POST /api/auth/reset-password` (`assertSameOrigin`, validates token + password strength + confirmation match).
- **UI Pages:**
  - Added `"Forgot password?"` link on `StaffLoginForm` (`src/features/auth/components/staff-login-form.tsx`).
  - `/forgot-password` (`src/app/(auth)/forgot-password/page.tsx` + `forgot-password-form.tsx`).
  - `/reset-password` (`src/app/(auth)/reset-password/page.tsx` + `reset-password-form.tsx`).

### Email Provider & Manual Configuration Required
- **No email provider existed previously.** Implemented a dependency-free **Resend HTTP API** adapter in `src/features/auth/email.ts`.
- **Required environment variables (not hardcoded):**
  - `RESEND_API_KEY` — Resend API key.
  - `EMAIL_FROM` — Verified sender address (e.g. `Little Canada <no-reply@yourdomain.com>`).
  - `NEXT_PUBLIC_APP_URL` — Public app base URL used to build reset links.
- **Status:** Until `RESEND_API_KEY` and `EMAIL_FROM` are configured, the server **never claims an email was sent** and surfaces a clear warning on `/forgot-password`.

---

## 2. Feature 2: Ethiopian Birr (`ETB`) Currency
- **Centralized utility (`src/lib/utils/currency.ts`):**
  - `CURRENCY_CODE = "ETB"`, `CURRENCY_NAME = "Ethiopian Birr"`.
  - `formatEtb(value)` → e.g., `ETB 1,250.00` (localized grouping, 2 decimal places).
  - `formatEtbCompact(value)` → chart axis ticks (e.g., `ETB 1.5k`).
  - **No automatic conversion, no exchange-rate math, and zero stored database values modified.**
- **Areas updated:**
  - **Shared helpers:** `src/features/menu/menu-client.ts`, `src/features/reports/reports-client.ts`.
  - **Public website:** `featured-menu-carousel.tsx`, `public-menu-browser.tsx`.
  - **Customer ordering & tracking:** `customer-order-experience.tsx`, `customer-order-tracker.tsx`, `order-confirmation-view.tsx`, `order-review-dialog.tsx`, `product-detail-sheet.tsx`.
  - **STAFF billing, payments & sessions:** `session-bill-dialog.tsx`, `session-detail-dialog.tsx`, `table-session-manager.tsx`.
  - **ADMIN reports & charts:** `daily-revenue-chart.tsx`, `reports-client.ts`.

---

## 3. Files Created / Modified
- **Created:**
  - `src/lib/utils/currency.ts`
  - `src/features/auth/email.ts`
  - `src/features/auth/password-reset.ts`
  - `src/features/auth/components/forgot-password-form.tsx`
  - `src/features/auth/components/reset-password-form.tsx`
  - `src/app/api/auth/forgot-password/route.ts`
  - `src/app/api/auth/reset-password/route.ts`
  - `src/app/(auth)/forgot-password/page.tsx`
  - `src/app/(auth)/reset-password/page.tsx`
  - `tests/forgot-password-and-etb.test.ts`
  - `docs/phase-17-admin-forgot-password-and-etb-currency.md`
- **Modified:**
  - `prisma/schema.prisma` (`PasswordResetToken` model + `User` relation)
  - `package.json` (`test:forgot-etb` script)
  - `src/features/auth/components/staff-login-form.tsx` (`Forgot password?` link)
  - `src/features/menu/menu-client.ts`, `src/features/reports/reports-client.ts`
  - `src/features/public-site/components/featured-menu-carousel.tsx`, `public-menu-browser.tsx`
  - `src/features/orders/components/customer-order-experience.tsx`, `customer-order-tracker.tsx`, `order-confirmation-view.tsx`, `order-review-dialog.tsx`, `product-detail-sheet.tsx`
  - `src/features/payments/components/session-bill-dialog.tsx`
  - `src/features/reports/components/daily-revenue-chart.tsx`
  - `src/features/table-sessions/components/session-detail-dialog.tsx`, `table-session-manager.tsx`

---

## 4. Test Results
- `npx tsc --noEmit` — **verified below**
- `npm run lint` — **verified below**
- `npm run test:forgot-etb` (live PostgreSQL) — **verified below**
