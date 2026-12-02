# Phase 4.2 — Table & QR Management Frontend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-02  
**Status:** Complete (Table management page, permanent QR display/download, role protection, and tests verified)

---

## 1. Pages & Components Created

- **Route:** `/admin/tables` (`src/app/(staff)/admin/tables/page.tsx` + `src/app/(staff)/admin/tables/layout.tsx`)
  - Protected by `ProtectedRoleLayout` with `ROLE_POLICIES.TABLES_AND_SESSIONS` (`ADMIN` and `STAFF` allowed; `KITCHEN` sees `403 Access Denied`; unauthenticated users redirect to `/login`).
  - Admin-only routes (`/admin`, `/admin/menu/*`) were scoped under `src/app/(staff)/admin/(admin-only)/layout.tsx` (`ROLE_POLICIES.SYSTEM_ADMIN` -> `ADMIN` only).
- **Navigation:** Enabled `Tables` (`/admin/tables`) in `src/features/auth/navigation.ts` for both `ADMIN` and `STAFF`.
- **Components & Client Helpers:**
  - `src/features/tables/table-client.ts` — Same-origin API helpers, Zod form validation (`validateTableForm`), QR PNG generation (`generateTableQrDataUrl`), and print-ready filename builder (`buildTableQrFilename`).
  - `src/features/tables/components/table-qr-dialog.tsx` — Modal displaying table number, high-contrast 512px PNG QR code on white background with quiet-zone margin, permanent destination URL, **Copy URL**, and **Download QR PNG** (`little-canada-<table-slug>.png`).
  - `src/features/tables/components/table-manager.tsx` — Table list, search, active/inactive filter, pagination, **Add Table** / Edit form (never exposes/edits `qrToken`), Activate/Deactivate toggle, and `ConfirmDeleteDialog` handling `409 Conflict` session-history errors.

---

## 2. QR Generation, URL Construction & Download

- Uses `qrcode` (`^1.5.4`) + `@types/qrcode` to render crisp 512×512 PNG QR codes (`margin: 4`, `errorCorrectionLevel: "M"`, `#222222` on `#FFFFFF`).
- Encodes the backend-provided `table.qrUrl` (`${NEXT_PUBLIC_APP_URL}/t/${qrToken}`), which never changes on table rename or activation toggles.
- Downloads directly via `<a href={qrDataUrl} download={filename}>` using meaningful filenames such as `little-canada-table-1.png`.

---

## 3. Tests & Verification Results

- `npm run test:tables-ui` (`tests/tables-ui.test.ts`): **5/5** passed.
- Regression suites (`test:tables`, `test:menu`, `test:menu-ui`, `test:auth`, `test:rbac`): all passed.
- `npx next typegen`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`: all passed (`0` errors).

---

## 4. Known Limitations & Remaining Work

- Customer-facing `/t/[qrToken]` landing page and `TableSession` management belong to Phase 5.
- Live Chrome DevTools visual click-through was not executed in this environment without Chrome remote debugging enabled.
