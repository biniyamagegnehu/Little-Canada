# Phase 2.5 — Little Canada Staff Login Interface

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Staff login UI implemented, connected to auth API, and verified)

---

## 1. Login Page Route

- **Route:** `/login` (`src/app/(auth)/login/page.tsx`)

---

## 2. Design & Color Palette

Inspired by the Canadian flag:

| Token | Hex | Usage |
|---|---|---|
| Canadian Red | `#D80621` | Top card accent bar, wordmark, primary submit button (`#B8051C` hover), focus rings, error messages |
| White | `#FFFFFF` | Page background, login card surface, button text |
| Charcoal | `#222222` | Headings, labels, input text |
| Light Gray | `#F5F5F5` | Input backgrounds, signed-in summary surface, subtle borders (`#E5E7EB`) |
| Muted Gray | `#6B7280` | Supporting copy, placeholders, `"Authorized staff only"` notice |

---

## 3. Branding Asset Used

- Inspected `public/` and confirmed only default Next.js starter SVGs existed (no Little Canada logo file present).
- Implemented `BrandWordmark` (`src/components/shared/brand-wordmark.tsx`) displaying **Little Canada** in Canadian Red (`#D80621`) with `"Burger • Pizza • Café"`.

---

## 4. Components Created

- `src/components/ui/button.tsx` — Reusable `Button` (`primary`, `secondary`, `ghost` variants).
- `src/components/ui/input.tsx` — Accessible `Input` with error styling (`aria-invalid`).
- `src/components/ui/label.tsx` — Accessible `Label`.
- `src/components/shared/brand-wordmark.tsx` — Little Canada wordmark.
- `src/features/auth/login-client.ts` — Client-side Zod validation (`validateLoginFields`) and API integration (`loginAndVerifyStaff`, `logoutStaff`).
- `src/features/auth/components/staff-login-form.tsx` — Responsive `"use client"` login form with show/hide password toggle, duplicate-submission guard (`submittingRef`), loading state, and signed-in confirmation state.
- `src/app/(auth)/login/page.tsx` — Server Component page at `/login`.

---

## 5. Authentication API Integration & Cookie Handling

1. Validates email and password client-side with `staffLoginSchema` (`validateLoginFields`).
2. Sends `POST /api/auth/login` with `credentials: "same-origin"` and `{ email, password }`.
3. Lets the backend establish the `HttpOnly` `lc_staff_session` cookie (never reads `document.cookie` or uses `localStorage`/`sessionStorage`).
4. Verifies the active session with `GET /api/auth/me` (`credentials: "same-origin"`, `cache: "no-store"`) and displays the backend-verified `{ name, email, role }` without inventing a dashboard.
5. Supports signing out via `POST /api/auth/logout`.

---

## 6. Error Handling & Responsive Behavior

- Displays inline field validation errors (`role="alert"`) and generic `401` (`"Invalid email or password."`) or network error banners without exposing account existence or secrets.
- Centered `max-w-md` card with `px-4` mobile gutters and `sm:px-8` desktop padding; full-width controls and visible `#D80621` keyboard focus outlines.
- No public registration link or password-recovery link.

---

## 7. Test Results

- `npm run test:login-ui` (`tests/login-ui.test.ts`): **5/5** passed (SSR rendering, Zod field validation, login -> `/api/auth/me` -> logout flow, network failure handling, duplicate-submission/loading/toggle checks).
- `npm run test:auth-api` & `npm run test:security`: database-backed Route Handler integration tests passed.

---

## 8. Known Limitations

- Protected staff dashboard layouts and role-based post-login redirects are deferred to Phase 2.6; after login, `/login` displays a verified signed-in summary card with a Sign out button.
- Live visual inspection in Chrome DevTools remains unavailable in this session without Chrome remote debugging enabled.
