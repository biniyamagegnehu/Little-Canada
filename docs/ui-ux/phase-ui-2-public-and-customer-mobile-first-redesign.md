# Little Canada — UI/UX Stage 2: Public & Customer Mobile-First Redesign

**Completion Date:** December 6, 2026  
**Project Path:** `C:\Users\biniy\Desktop\Dev\Little-Canada`  
**Stage Scope:** Mobile-first redesign and Stage 1 design-token migration for `/login`, `/t/[qrToken]`, and `/track/[token]` only. Operational routes (`/staff`, `/admin`, `/admin/tables`, `/admin/table-sessions`, `/kitchen`) were intentionally left untouched.

---

## 1. Files Changed

### Modified Application & Shared UI Files
- `src/components/ui/dialog.tsx` — Added optional `variant?: "center" | "sheet"` prop (defaults to `"center"` for full backward compatibility) to support mobile-first bottom sheets (`items-end sm:items-center`, `rounded-t-2xl sm:rounded-2xl`).
- `src/app/(auth)/login/page.tsx` — Migrated `/login` layout and `Suspense` fallback to `--lc-*` tokens and added `ThemeToggle` (`variant="cycle"`).
- `src/features/auth/components/staff-login-form.tsx` — Migrated all colors to `--lc-*` tokens, increased input/button touch targets (`h-11`), and replaced outdated Phase 2 copy.
- `src/app/t/[qrToken]/page.tsx` — Migrated `Suspense` fallback to `bg-lc-bg text-lc-text-secondary`.
- `src/features/orders/components/customer-order-experience.tsx` — Redesigned header (with `BrandWordmark`, table pill, `ThemeToggle`, and active-order tracking shortcut), category pills, responsive product cards with detail-sheet trigger, sticky bottom cart bar (`pb-28` clearance), and full `--lc-*` theme migration.
- `src/features/orders/components/order-review-dialog.tsx` — Migrated from custom fixed overlay to shared `<Dialog variant="sheet" maxWidth="lg">` and `<Textarea>` primitive with `--lc-*` tokens.
- `src/features/orders/components/order-confirmation-view.tsx` — Migrated to shared `<Badge>` and `--lc-*` tokens with clear primary/secondary next-step actions.
- `src/app/track/[token]/page.tsx` — Migrated `Suspense` fallback to `bg-lc-bg text-lc-text-secondary`.
- `src/features/orders/components/customer-order-tracker.tsx` — Migrated all surfaces, progress steps, timestamps, and error/warning banners to `--lc-*` tokens and `<Badge>`; added `ThemeToggle` to standalone header.

### Created Application Files
- `src/features/orders/components/product-detail-sheet.tsx` — Mobile-first bottom sheet using shared `<Dialog variant="sheet">` displaying larger product image, full name, price, availability status, full description, quantity stepper (`h-11 w-11` buttons), and add/update cart action using existing `PublicMenuProductDto` fields only.

### Updated Tests
- `tests/login-ui.test.ts` — Updated assertions from legacy `#D80621` to `bg-lc-primary`, `ThemeToggle`, and removal of stale `"next phase"` copy.
- `tests/orders-ui.test.ts` — Added unit/SSR tests for `ProductDetailSheet` (available & unavailable states, `role="dialog"`, calculated line total) and automated checks verifying zero legacy hex colors (`#D80621`, `#F5F5F5`, `#E5E7EB`, `#222222`, `#6B7280`) remain in Stage UI-2 customer files.

---

## 2. Login Improvements (`/login`)
- Replaced all hardcoded `#FFFFFF`, `#222222`, `#6B7280`, `#E5E7EB`, `#F5F5F5`, and `#D80621` colors with `bg-lc-bg`, `bg-lc-surface`, `bg-lc-surface-elevated`, `border-lc-border`, `text-lc-text`, `text-lc-text-secondary`, `bg-lc-primary`, and `lc-danger-*` tokens.
- Added `ThemeToggle` (`variant="cycle"`) above the centered card so staff can toggle light, dark, and system themes prior to signing in.
- Preserved `BrandWordmark`, email/password validation, password show/hide toggle (`aria-pressed`, `aria-label`), `submittingRef` duplicate-submission guard, `redirectIfAuthenticated()`, and absence of registration/reset links.
- Removed outdated `"Protected staff workspace routes will be connected in the next phase."` text.

---

## 3. Customer Menu Improvements (`/t/[qrToken]`)
- **Compact Sticky Header:** Displays `BrandWordmark` (`Table Ordering`), compact table identifier pill (`verification.tableNumber`), `ThemeToggle`, and an `Active Order` (`Track Order`) button whenever an in-memory `confirmedOrder` exists.
- **Category Navigation:** Horizontally scrollable pills (`-mx-4 overflow-x-auto px-4`) with `min-h-9` touch targets and `aria-pressed` active state (`bg-lc-primary text-white`).
- **Product Cards:** Responsive image sizing (`h-20 w-20 sm:h-24 sm:w-24`), clear price highlight (`text-lc-primary`), `"View details"` affordance opening the Product Detail Sheet, and direct 1-tap `"Add to Order"` / inline `− / +` stepper.

---

## 4. Product Detail Sheet Behavior
- Implemented in `src/features/orders/components/product-detail-sheet.tsx` on top of the shared `<Dialog variant="sheet" maxWidth="md">` primitive.
- Selecting any product card opens the sheet with:
  - Larger product image (`h-52 sm:h-60`) or clean fallback placeholder when `imageUrl` is `null`.
  - Full product name, price, availability `<Badge>`, and full untruncated description.
  - Quantity stepper (`h-11 w-11` buttons clamped to `1..MAX_ITEM_QUANTITY`), initialized to the item's current cart quantity if already in cart.
  - `"Add to Order • $XX.XX"` or `"Update Cart • $XX.XX"` primary action.
- Strictly uses existing `PublicMenuProductDto` fields only — no unsupported modifiers/options were added.

---

## 5. Cart and Order Review Improvements
- **Sticky Bottom Cart Bar:** Tokenized with `bg-lc-surface/95 backdrop-blur border-t border-lc-border`, displaying total item count, estimated total, and `Review Order (N)` button (`h-11`).
- **Bottom Clearance:** `<main>` uses `pb-28` so the sticky cart bar never covers the final menu items.
- **Order Review (`OrderReviewDialog`):** Migrated from a custom `fixed inset-0` backdrop to `<Dialog variant="sheet" maxWidth="lg" disableClose={isSubmitting}>`, gaining `Escape`-key dismissal, backdrop click dismissal, and consistent dark/light surface tokens, while using `<Textarea>` and semantic warning/danger banners.
- **Order Confirmation (`OrderConfirmationView`):** Tokenized with `bg-lc-success`, `<Badge variant="success">`, `bg-lc-surface-elevated` summary grid, and prominent `Track Order Status` + `Start Another Order` buttons (`h-12`).

---

## 6. Order Tracking Improvements (`/track/[token]`)
- Migrated `src/app/track/[token]/page.tsx` and `CustomerOrderTracker` to `--lc-*` tokens and `<Badge>` (`danger` for `CANCELLED`, `success` for `SERVED`, `info` for `READY`, `warning` for `RECEIVED`/`PREPARING`).
- Added `ThemeToggle` (`variant="cycle"`) to the standalone sticky header alongside `BrandWordmark`.
- Preserved all 5 order statuses (`RECEIVED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED`), 12-second visibility-aware polling, terminal-state stop behavior, transient error preservation, and zero `localStorage`/`sessionStorage` usage.

---

## 7. Light / Dark Theme Verification
- **Static & Test Verification:** Verified via code inspection and `tests/orders-ui.test.ts` + `tests/login-ui.test.ts` that all Stage UI-2 files use `--lc-*` CSS custom properties (`bg-lc-bg`, `bg-lc-surface`, `bg-lc-surface-elevated`, `text-lc-text`, `text-lc-text-secondary`, `border-lc-border`, `bg-lc-primary`, `lc-success-*`, `lc-warning-*`, `lc-danger-*`, `lc-info-*`) defined in `src/app/globals.css` (`:root` and `.dark`) and `ThemeProvider`.
- **Live Browser Verification:** Not executed in this cycle (see Section 11).

---

## 8. Responsive Testing Results by Viewport
- **Static CSS / Layout Verification:**
  - **Phone (`360px`, `390px`, `430px`):** Single-column product grid (`grid-cols-1`), horizontal category pill scroll (`overflow-x-auto`), bottom-sheet presentation for `ProductDetailSheet` and `OrderReviewDialog` (`items-end rounded-t-2xl`), `pb-28` bottom clearance above sticky cart bar, 2-column tracking progress grid (`grid-cols-2`).
  - **Tablet (`768px`, `820px`, `1024px`):** 2-column product grid (`sm:grid-cols-2`), centered modal presentation (`sm:items-center sm:rounded-2xl`), 4-column tracking progress grid (`sm:grid-cols-4`).
  - **Desktop (`1280px`, `1440px`):** Constrained readable `max-w-4xl` ordering container and `max-w-3xl` tracking container, centered `max-w-md` login card.
- **Live Browser Viewport Testing:** Not executed in this cycle (see Section 11).

---

## 9. Accessibility Improvements
- Migrated `OrderReviewDialog` and `ProductDetailSheet` onto shared `<Dialog>` for consistent `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `Escape`-key dismissal.
- Added `aria-pressed` to category filter pills, `aria-label="View details for <product>"` to product detail triggers, and `focus-visible:outline-2 focus-visible:outline-lc-primary` across interactive controls.
- Maintained `h-10`–`h-12` (`40px`–`48px`) touch targets on primary buttons, inputs, and quantity steppers.

---

## 10. Tests Executed and Actual Results

| Check / Command | Result | Details |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | Zero TypeScript errors after final edits |
| `npm run lint` | **Passed** (`exit 0`) | Zero ESLint warnings/errors |
| `npm run test:design-system` | **Passed** (`5/5`) | All 5 Stage 1 design system tests passed |
| `npm run test:login-ui` | **Passed** (`5/5`) | All 5 login UI tests passed |
| `npm run test:orders-ui` | **Passed** (`6/6`) | All 6 customer ordering + `ProductDetailSheet` + token migration tests passed |
| `npm run test:kitchen-ui` | **Passed** (`4/4`) | All 4 tracking & kitchen UI tests passed |
| `npm run build` (Turbopack) | **Failed** (`exit 1`) | Turbopack panicked spawning PostCSS child process on `src/app/globals.css.css` in this Windows environment (`node process exited before we could connect to it with exit code: 0`) |
| `npx next build --webpack` (`BypassSandbox: true`) | **Passed** (`exit 0`) | Full production build succeeded (`32/32` static/partial-prerendered pages generated, including `/login`, `/t/[qrToken]`, `/track/[token]`) |

---

## 11. Known Issues and Limitations
1. **No Live Browser Verification:** Real browser viewport rendering (`360px`–`1440px`), touch scrolling, dark-mode contrast checks, and interactive focus/keyboard traversal were not executed in a live browser during this cycle.
2. **Turbopack Build Panic on Windows:** `next build` (Turbopack) fails on `globals.css.css` worker IPC in this environment; `npx next build --webpack` succeeds cleanly.
3. **Operational Routes Untouched:** `/staff`, `/kitchen`, `/admin/menu*`, `/admin/tables`, `/admin/table-sessions`, and `/admin/reports` remain on their pre-Stage-UI-2 styling by design for subsequent stages.

---

## 12. Confirmation of Preserved Contracts
All existing business logic, API endpoints, request/response schemas, tracking-token security (in-memory only, no `localStorage`/`sessionStorage`), authentication/authorization guards, and Prisma schema/migrations were preserved without modification.
