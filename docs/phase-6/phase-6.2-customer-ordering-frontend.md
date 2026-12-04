# Phase 6.2 — Customer Ordering Frontend

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-04  
**Status:** Complete (`/t/[qrToken]` customer ordering UI, cart & price reconciliation, idempotent order submission, confirmation view, tests, and production build verified)

---

## 1. Routes & Components Created

- **Public Route:**
  - `src/app/t/[qrToken]/page.tsx` — Public customer ordering route (no authentication required) wrapping `params` access in `<Suspense>` for Next.js 16 Cache Components and rendering `<CustomerOrderExperience qrToken={qrToken} />`.
- **Client Helpers & Cart Logic:**
  - `src/features/orders/customer-client.ts` — API wrappers (`verifyTableQr`, `fetchPublicMenu`, `submitPublicOrder`), CSPRNG `generateClientIdempotencyKey()`, table-QR-isolated cart state (`createEmptyCart`, `addToCart`, `updateCartQuantity`, `removeFromCart`), integer-cent estimate calculations (`calculateCartItemSubtotal`, `calculateCartEstimate`), pre-submit menu reconciliation (`reconcileCartWithMenu`), and Zod validation (`validateOrderBeforeSubmit`).
- **UI Components (`src/features/orders/components/`):**
  - `customer-order-experience.tsx` — Mobile-first ordering page using Little Canada's Canadian flag palette (`#D80621`, `#FFFFFF`, `#222222`, `#F5F5F5`, `#6B7280`) and `<BrandWordmark subtitle="Table Ordering" />`, handling QR verification states, category pills, product cards, availability badges, sticky bottom cart bar, and review/confirmation transitions.
  - `order-review-dialog.tsx` — Accessible review modal showing item quantities/subtotals, optional notes (`maxLength={500}`), price/availability reconciliation notices, kitchen/café-payment disclosures, and duplicate-submit protection.
  - `order-confirmation-view.tsx` — Displays backend-returned `orderNumber`, `tableNumber`, `status`, `createdAt`, `items`, `notes`, and authoritative `totalAmount`, plus a **Start Another Order** action.

---

## 2. QR Verification, Menu & Cart Behavior

- **QR Verification (`GET /api/tables/verify`):** Handles `AVAILABLE` (menu & ordering enabled), `INACTIVE` (ordering unavailable, contact staff), `NO_OPEN_SESSION` (ask staff to open table + Check Again), `404`/`400` (invalid QR), and network errors (Try Again).
- **Menu (`GET /api/menu`):** Displays active categories and active products with prices, descriptions, and images; marks unavailable items clearly and prevents adding them to the cart; handles empty, loading, and error states.
- **Cart & Reconciliation:** Enforces `MAX_ITEM_QUANTITY` (`50`) and `MAX_ORDER_ITEMS` (`50`), isolates the cart to its `qrToken`, and reconciles against `GET /api/menu` right before submission so any price changes or newly unavailable items are surfaced clearly before the customer confirms.

---

## 3. Order Submission, Idempotency & Tracking-Token Privacy

- Generates a CSPRNG `Idempotency-Key` (`crypto.randomUUID()` / `crypto.getRandomValues()`) per order attempt, reuses the same key across retries after recoverable errors, and generates a new key only when starting a new order round or after cart contents change.
- Treats both `201 Created` and `200 OK` (idempotent replay) as success.
- Keeps the backend-issued `trackingToken` strictly in short-lived React component state—never logging it, never placing it in URLs or error messages, and never writing it to `localStorage` or `sessionStorage`.

---

## 4. Verification Results

- `npx next typegen` — passed
- `npx tsc --noEmit` — passed
- `npm run lint` — passed (`0` errors, `0` warnings)
- `npm run test:orders-ui` (`tests/orders-ui.test.ts`) — **5/5** passed
- `npm run test:orders` (`tests/orders.test.ts`) — **4/4** passed
- `npm run test:sessions` (`tests/table-sessions.test.ts`) — **3/3** passed
- `npm run test:tables` (`tests/tables.test.ts`) — **4/4** passed
- `npm run test:tables-ui` (`tests/tables-ui.test.ts`) — **5/5** passed
- `npm run test:menu` (`tests/menu.test.ts`) — **5/5** passed
- `npm run test:menu-ui` (`tests/menu-ui.test.ts`) — **4/4** passed
- `npm run test:auth` (`tests/auth.test.ts`) — **6/6** passed
- `npm run test:rbac` (`tests/authorization.test.ts`) — **3/3** passed
- `npm run build` — passed (27/27 routes compiled and built, including `◐ /t/[qrToken]`)

---

## 5. Known Limitations

- Customer order tracking endpoints and live tracking UI are deferred to Phase 7.
- Kitchen order board and status transitions are deferred to Phase 7, and payment recording to Phase 9.
