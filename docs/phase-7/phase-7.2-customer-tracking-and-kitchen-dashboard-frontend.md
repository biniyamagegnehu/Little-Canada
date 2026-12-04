# Phase 7.2 — Customer Order Tracking and Kitchen Dashboard Frontend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-04  
**Status:** Complete (Customer tracking `/track/[token]`, confirmation tracking integration, kitchen dashboard `/kitchen` & `/kitchen/orders`, polling & inactive-tab handling, tests, and production build verified)

---

## 1. Pages, Routes & Components Created

- **Customer Tracking Route:**
  - `src/app/track/[token]/page.tsx` — Public tracking route (no authentication required) wrapping `params` in `<Suspense>` for Next.js 16 Cache Components and rendering `<CustomerOrderTracker token={token} />`.
- **Kitchen Dashboard Routes:**
  - `src/app/(staff)/kitchen/orders/page.tsx` — Kitchen order dashboard route.
  - `src/app/(staff)/kitchen/page.tsx` — Updated kitchen home route to render `<KitchenDashboard />`.
  - Protected by `src/app/(staff)/kitchen/layout.tsx` (`ROLE_POLICIES.KITCHEN_OPERATIONS`: `ADMIN`, `KITCHEN` allowed; `STAFF` denied; unauthenticated redirected to `/login`).
- **Client Helpers & Components (`src/features/orders/`):**
  - `src/features/orders/tracking-kitchen-client.ts` — API wrappers (`fetchCustomerOrderTracking`, `fetchKitchenOrders`, `updateKitchenOrderStatusClient`), progress/status metadata (`ORDER_STATUS_DISPLAY`, `TRACKING_PROGRESS_STEPS`, `isTerminalOrderStatus`), valid action helpers (`getAvailableKitchenActions`), incremental delta merging (`mergeIncrementalKitchenOrders`), polling guard (`shouldPollNow`), and time formatters (`formatElapsedSince`, `formatOrderTimestamp`).
  - `src/features/orders/components/customer-order-tracker.tsx` — Mobile-first tracking UI with 4-step progress indicator (`RECEIVED → PREPARING → READY → SERVED`), separate `CANCELLED` terminal card, 12-second polling, inactive-tab pause/resume, and network-error preservation.
  - `src/features/orders/components/order-confirmation-view.tsx` & `src/features/orders/components/customer-order-experience.tsx` — Added in-memory **Track Order Status** integration from confirmation without storing `trackingToken` in `localStorage`, `sessionStorage`, or URLs.
  - `src/features/orders/components/kitchen-dashboard.tsx` — Kitchen display board organizing active orders into `RECEIVED`, `PREPARING`, and `READY` columns, supporting status/table filters, FIFO/newest sorting, pagination, 10-second `updatedAfter` incremental polling, `409 Conflict` auto-refresh, and role-gated action buttons.
  - `src/features/orders/components/cancel-order-dialog.tsx` — Accessible cancellation confirmation dialog with optional `reason` (`maxLength={300}`).

---

## 2. Polling & Role-Based UI Behavior

- **Customer Tracking Polling:** Polls `GET /api/orders/track/[token]` every 12 seconds while non-terminal and tab is visible; stops automatically on `SERVED` or `CANCELLED`; pauses when tab is hidden and refreshes immediately upon return; prevents overlapping requests; preserves last known order state on network errors.
- **Kitchen Dashboard Polling:** Polls `GET /api/kitchen/orders` every 10 seconds using `updatedAfter` (`serverTime`) in `ACTIVE` queue mode; pauses when tab is hidden and refreshes immediately on tab return; prevents overlapping requests.
- **Role-Based UI:** `ADMIN` and `KITCHEN` receive valid transition controls (`Start Preparing`, `Mark Ready`, `Mark Served`, `Cancel Order`); `canManageStatus={false}` (`STAFF`) hides all status-management controls.

---

## 3. Verification Results

- `npx next typegen` — passed
- `npx tsc --noEmit` — passed
- `npm run lint` — passed (`0` errors, `0` warnings)
- `npm run test:kitchen-ui` (`tests/tracking-kitchen-ui.test.ts`) — **4/4** passed
- `npm run test:orders-ui` (`tests/orders-ui.test.ts`) — **5/5** passed
- `npm run test:kitchen` (`tests/kitchen-tracking.test.ts`) — **4/4** passed
- `npm run test:orders` (`tests/orders.test.ts`) — **4/4** passed
- `npm run test:sessions` (`tests/table-sessions.test.ts`) — **3/3** passed
- `npm run test:tables` (`tests/tables.test.ts`) — **4/4** passed
- `npm run test:tables-ui` (`tests/tables-ui.test.ts`) — **5/5** passed
- `npm run test:menu` (`tests/menu.test.ts`) — **5/5** passed
- `npm run test:menu-ui` (`tests/menu-ui.test.ts`) — **4/4** passed
- `npm run test:auth` (`tests/auth.test.ts`) — **6/6** passed
- `npm run test:rbac` (`tests/authorization.test.ts`) — **3/3** passed
- `npm run build` — passed (30/30 routes compiled and built, including `◐ /kitchen`, `◐ /kitchen/orders`, and `◐ /track/[token]`)

---

## 4. Known Limitations & Remaining Work

- Payment recording and table-session closure remain separate and deferred to Phase 9.
- Browser-level end-to-end tests with a live headless browser are not included; UI tests verify SSR rendering, API client contracts, polling guards, and RBAC rules via Node's test runner.
