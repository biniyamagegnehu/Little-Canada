# Little Canada — UI/UX Stage 1: Complete Application Audit and User-Flow Mapping

**Audit Date:** December 6, 2026  
**Project Path:** `C:\Users\biniy\Desktop\Dev\Little-Canada`  
**Audit Scope:** Strictly read-only inspection and documentation of all UI routes, layouts, shared primitives, theme infrastructure, and feature components. No application source files were modified.

---

## 1. Executive Summary

Little Canada has completed its functional backend and frontend phases (Phases 0–10) as well as two partial UI/UX foundation/admin stages:
- **Stage 1 (Design System & Theme Foundation)** established centralized CSS design tokens in `src/app/globals.css` (`--lc-primary: #c62828`, light/dark palettes, semantic status tokens), `ThemeProvider` / `ThemeToggle`, tokenized primitives in `src/components/ui/`, and shared components in `src/components/shared/`.
- **Stage 2 (Admin Layout & Dashboard Redesign)** modernized `StaffShell` (`src/components/shared/staff-shell.tsx`) and `AdminDashboardOverview` (`src/features/admin/components/admin-dashboard-overview.tsx`) with grouped sidebar navigation, breadcrumbs, and tokenized cards/skeletons.

However, **the rest of the application has not yet been migrated to the Stage 1 design system or mobile-first UX patterns**:
1. **Theme & Brand Fragmentation:** Over 15 active feature components, route `Suspense` fallbacks, and `/login` still hardcode Phase 2–10 light-only hex colors (`#D80621`, `#F5F5F5`, `#E5E7EB`, `#222222`, `#6B7280`), breaking dark mode across Customer Ordering, Order Tracking, Kitchen Display, Menu Management, Tables/QR, Table Sessions, Payments, Reports, and Staff Login.
2. **Customer Menu & Product Detail Gap:** On `/t/[qrToken]`, product descriptions are truncated (`line-clamp-2`) on list cards with no product detail modal/sheet for viewing full descriptions, larger imagery, or selecting quantity before adding to the cart. Public customer pages (`/t/[qrToken]`, `/track/[token]`) also lack a `ThemeToggle`.
3. **Staff Workspace Dead-End:** `/staff` (`src/app/(staff)/staff/page.tsx`) remains a Phase 2 placeholder card with no operational links to `/admin/tables` or `/admin/table-sessions`, while `STAFF_NAV_ITEMS` includes a disabled `Payments ("Soon")` entry even though payment recording (`SessionBillDialog`) already works inside `/admin/table-sessions`.
4. **Custom Unstandardized Dialogs:** Seven feature dialogs (`OrderReviewDialog`, `CancelOrderDialog`, `TableQrDialog`, `OpenSessionDialog`, `SessionDetailDialog`, `CloseSessionDialog`, `SessionBillDialog`) implement custom `fixed inset-0` backdrops instead of the tokenized Stage 1 `<Dialog>` primitive, missing consistent `Escape`-key dismissal and dark-mode surfaces.
5. **Mobile Navigation:** `StaffShell` uses a top collapsible drawer (`#mobile-staff-nav`) below `lg` (`1024px`) rather than a role-specific mobile bottom navigation bar for fast thumb-reachable switching.

---

## 2. Complete Application Route Inventory

All 14 UI routes under `src/app/` were inspected (API routes under `src/app/api/` are excluded from UI rendering and noted only where referenced by pages).

### 2.1 `/` — Root Landing Page
- **Route path:** `/`
- **Route file path:** `src/app/page.tsx`
- **Route type / layout:** Public Server Component inside `RootLayout` (`src/app/layout.tsx`)
- **Target role(s) / access rules:** Public (unauthenticated)
- **Page purpose:** Branded entry landing card introducing Little Canada QR Ordering System
- **Primary user actions:** Toggle light/dark/system theme (`ThemeToggle variant="cycle"`)
- **Data fetched / API endpoints used:** None
- **Current UI/styling state:** Tokenized (`bg-lc-bg`, `Card`, `BrandWordmark`, `ThemeToggle`)
- **Current UX/mobile issues:** Dead-end page — provides no navigation link to `/login` for staff or instructions/demo info for visitors
- **Recommended redesign action:** Add a clean primary/secondary CTA to `/login` ("Staff Sign In") and concise QR-ordering guidance

### 2.2 `/login` — Staff Sign In
- **Route path:** `/login`
- **Route file path:** `src/app/(auth)/login/page.tsx`
- **Route type / layout:** Public auth page with `Suspense` + `LoginAuthGate` (`redirectIfAuthenticated()`)
- **Target role(s) / access rules:** Unauthenticated staff/admin/kitchen users (authenticated users redirect)
- **Page purpose:** Email + password sign-in form (`StaffLoginForm`)
- **Primary user actions:** Enter email/password, toggle password visibility, submit login
- **Data fetched / API endpoints used:** `POST /api/auth/login`
- **Current UI/styling state:** Legacy hardcoded light colors (`bg-white`, `#222222`, `#E5E7EB`, `#D80621`, `#F5F5F5`)
- **Current UX/mobile issues:** Broken in dark mode; no `ThemeToggle`; stale copy in `StaffLoginForm` ("Protected staff workspace routes will be connected in the next phase")
- **Recommended redesign action:** Migrate to Stage 1 `Card`, `Input`, `Button`, `BrandWordmark`, `ThemeToggle`, semantic tokens, and remove stale Phase 2 copy

### 2.3 `/t/[qrToken]` — Customer QR Ordering
- **Route path:** `/t/[qrToken]`
- **Route file path:** `src/app/t/[qrToken]/page.tsx`
- **Route type / layout:** Dynamic public route inside `RootLayout` (`Suspense` + `CustomerOrderExperience`)
- **Target role(s) / access rules:** Public (validated via table `qrToken` and active `TableSession`)
- **Page purpose:** Table-scoped menu browsing, cart building, order submission, confirmation, and inline tracking
- **Primary user actions:** Browse categories, search/filter items, add/increment/decrement cart items, open `OrderReviewDialog`, submit order, track order
- **Data fetched / API endpoints used:** Public menu & table-session context API, `POST /api/public/orders`, and `GET /api/public/orders/[trackingToken]` (via embedded `CustomerOrderTracker`)
- **Current UI/styling state:** Legacy hardcoded light colors (`#F5F5F5`, `#222222`, `#D80621`, `#E5E7EB`, `#6B7280`), including route `Suspense` fallback
- **Current UX/mobile issues:** No product detail modal/sheet (descriptions truncated via `line-clamp-2`); no `ThemeToggle`; broken dark mode; custom `OrderReviewDialog` lacks `Escape` handler
- **Recommended redesign action:** Migrate to Stage 1 tokens + `ThemeToggle`; add mobile-first Product Detail Sheet/Modal (image, name, full description, price, quantity stepper, add-to-cart); use tokenized `<Dialog>` for review sheet

### 2.4 `/track/[token]` — Customer Order Tracking
- **Route path:** `/track/[token]`
- **Route file path:** `src/app/track/[token]/page.tsx`
- **Route type / layout:** Dynamic public route inside `RootLayout` (`Suspense` + `CustomerOrderTracker`)
- **Target role(s) / access rules:** Public (private random `trackingToken`)
- **Page purpose:** Live status progress tracker (`RECEIVED` → `PREPARING` → `READY` → `SERVED` or `CANCELLED`)
- **Primary user actions:** View status timeline, order items/total, manual retry on error
- **Data fetched / API endpoints used:** `GET /api/public/orders/[token]` (12s interval polling while non-terminal & tab visible)
- **Current UI/styling state:** Legacy hardcoded light colors (`#F5F5F5`, `#E5E7EB`, `#D80621`, `#222222`, `#6B7280`)
- **Current UX/mobile issues:** Broken dark mode; no `ThemeToggle`; route `Suspense` fallback hardcoded `#F5F5F5`
- **Recommended redesign action:** Migrate to Stage 1 tokens, semantic status badges, and header `ThemeToggle`

### 2.5 `/admin` — Admin Dashboard Overview
- **Route path:** `/admin`
- **Route file path:** `src/app/(staff)/admin/(admin-only)/page.tsx`
- **Route type / layout:** Protected nested layout (`ProtectedRoleLayout` with `ROLE_POLICIES.SYSTEM_ADMIN` → `["ADMIN"]`, `StaffShell`)
- **Target role(s) / access rules:** `ADMIN` only (`STAFF` and `KITCHEN` see `AccessDeniedCard`)
- **Page purpose:** Executive overview of daily revenue, active kitchen orders, open table sessions, and quick navigation
- **Primary user actions:** View KPIs, navigate to Reports, Kitchen, Menu, Tables, or Sessions
- **Data fetched / API endpoints used:** Daily report API, active kitchen orders API, open table sessions API
- **Current UI/styling state:** Tokenized in Stage 2 (`AdminDashboardOverview`, `PageContainer`, `PageHeader`, `Card`, `Skeleton`, `EmptyState`, `Badge`)
- **Current UX/mobile issues:** Sidebar has disabled `"Soon"` placeholders (`Payments`, `Staff Management`); mobile relies on top drawer instead of bottom nav
- **Recommended redesign action:** Keep Stage 2 design; clean up sidebar placeholders and pair with mobile bottom navigation bar

### 2.6 `/admin/menu` — Menu Management Overview
- **Route path:** `/admin/menu`
- **Route file path:** `src/app/(staff)/admin/(admin-only)/menu/page.tsx`
- **Route type / layout:** Protected (`ADMIN` only via `(admin-only)/layout.tsx` + `StaffShell`)
- **Target role(s) / access rules:** `ADMIN` only
- **Page purpose:** Entry hub linking to Categories and Products management
- **Primary user actions:** Navigate to `/admin/menu/categories` or `/admin/menu/products`
- **Data fetched / API endpoints used:** None directly (`MenuOverviewPanel` links out)
- **Current UI/styling state:** Legacy hardcoded light colors; does not use `PageHeader` or `Card`
- **Current UX/mobile issues:** Broken dark mode; sparse 2-card hub that could surface live category/product summary counts or tab switcher
- **Recommended redesign action:** Migrate to Stage 1 `PageHeader` + `Card` + semantic tokens

### 2.7 `/admin/menu/categories` — Menu Categories Manager
- **Route path:** `/admin/menu/categories`
- **Route file path:** `src/app/(staff)/admin/(admin-only)/menu/categories/page.tsx`
- **Route type / layout:** Protected (`ADMIN` only via `(admin-only)/layout.tsx` + `StaffShell`)
- **Target role(s) / access rules:** `ADMIN` only
- **Page purpose:** Create, edit, filter, paginate, and delete menu categories
- **Primary user actions:** Search/filter categories, create/edit category form, delete via `ConfirmDeleteDialog`
- **Data fetched / API endpoints used:** Admin categories CRUD endpoints (`/api/admin/categories*`)
- **Current UI/styling state:** Legacy hardcoded light colors in `CategoryManager` (note: `ConfirmDeleteDialog` is already tokenized)
- **Current UX/mobile issues:** Broken dark mode; inline form + list layout needs mobile-friendly spacing and `PageHeader`
- **Recommended redesign action:** Migrate `CategoryManager` to Stage 1 `PageHeader`, `Card`, `Input`, `Select`, `Button`, `Badge`, and semantic tokens

### 2.8 `/admin/menu/products` — Menu Products Manager
- **Route path:** `/admin/menu/products`
- **Route file path:** `src/app/(staff)/admin/(admin-only)/menu/products/page.tsx`
- **Route type / layout:** Protected (`ADMIN` only via `(admin-only)/layout.tsx` + `StaffShell`)
- **Target role(s) / access rules:** `ADMIN` only
- **Page purpose:** Create, edit, upload images, toggle availability/active state, filter, and delete products
- **Primary user actions:** Filter by search/category/availability/active, create/edit product + upload image, delete via `ConfirmDeleteDialog`
- **Data fetched / API endpoints used:** Admin categories + products CRUD + image upload endpoints
- **Current UI/styling state:** Legacy hardcoded light colors in `ProductManager`
- **Current UX/mobile issues:** Broken dark mode; 4-filter toolbar + form can feel cramped on 360px–390px screens
- **Recommended redesign action:** Migrate to Stage 1 primitives and responsive collapsible filter/form drawer or sheet on mobile

### 2.9 `/admin/reports` — Administrator Reports
- **Route path:** `/admin/reports`
- **Route file path:** `src/app/(staff)/admin/(admin-only)/reports/page.tsx`
- **Route type / layout:** Protected (`ADMIN` only via `(admin-only)/layout.tsx` + `StaffShell`)
- **Target role(s) / access rules:** `ADMIN` only
- **Page purpose:** Sales, order volume, payment method breakdown, top products, and daily revenue chart
- **Primary user actions:** Switch presets (`daily`, `weekly`, `monthly`, `custom`), pick custom dates, inspect chart & tables
- **Data fetched / API endpoints used:** Phase 10.1 reports API
- **Current UI/styling state:** Legacy hardcoded light colors in `ReportsDashboard` and `DailyRevenueChart` (`#D80621`, `#E5E7EB`, `#F5F5F5`, `#222222`)
- **Current UX/mobile issues:** Broken dark mode; custom SVG chart sets `min-w-[520px]` inside `overflow-x-auto`, requiring horizontal scroll on mobile
- **Recommended redesign action:** Tokenize `ReportsDashboard` and `DailyRevenueChart` using `--lc-*` CSS variables; improve mobile chart readability/legend

### 2.10 `/admin/tables` — Tables & Permanent QR Management
- **Route path:** `/admin/tables`
- **Route file path:** `src/app/(staff)/admin/tables/page.tsx`
- **Route type / layout:** Protected (`admin/tables/layout.tsx` → `ROLE_POLICIES.TABLES_AND_SESSIONS` = `["ADMIN", "STAFF"]`)
- **Target role(s) / access rules:** `ADMIN`, `STAFF`
- **Page purpose:** Create/edit/delete dining tables and view/copy/download permanent table QR codes
- **Primary user actions:** Create/edit table, open `TableQrDialog` (copy URL, download PNG), delete via `ConfirmDeleteDialog`
- **Data fetched / API endpoints used:** Admin tables CRUD endpoints
- **Current UI/styling state:** Legacy hardcoded light colors in `TableManager` and `TableQrDialog`
- **Current UX/mobile issues:** Broken dark mode; `TableQrDialog` rolls custom fixed overlay without `Escape` key handler
- **Recommended redesign action:** Migrate `TableManager` to Stage 1 tokens and `TableQrDialog` to `<Dialog>`

### 2.11 `/admin/table-sessions` — Table Sessions, Billing & Closure
- **Route path:** `/admin/table-sessions`
- **Route file path:** `src/app/(staff)/admin/table-sessions/page.tsx`
- **Route type / layout:** Protected (`admin/table-sessions/layout.tsx` → `ROLE_POLICIES.TABLES_AND_SESSIONS` = `["ADMIN", "STAFF"]`)
- **Target role(s) / access rules:** `ADMIN`, `STAFF`
- **Page purpose:** Open table sessions, inspect orders in a session, record full payment, and close sessions
- **Primary user actions:** Filter by status/table, open `OpenSessionDialog`, view `SessionDetailDialog`, record payment via `SessionBillDialog`, close via `CloseSessionDialog`
- **Data fetched / API endpoints used:** Table sessions API, tables API, session bill / payment recording API
- **Current UI/styling state:** Legacy hardcoded light colors across `TableSessionManager`, `OpenSessionDialog`, `SessionDetailDialog`, `CloseSessionDialog`, `SessionBillDialog`, `SessionStatusBadge`, `PaymentStatusBadge`
- **Current UX/mobile issues:** Broken dark mode; stale copy referencing `"Phase 9.1"`; 4 custom modal overlays lack `Escape` key handling; payment action is nested inside session rows/modals while sidebar `Payments` item is disabled
- **Recommended redesign action:** Migrate all 7 components/dialogs to Stage 1 `<Dialog>`, `<Badge>`, `<Card>`, and semantic tokens; remove stale `"Phase 9.1"` copy

### 2.12 `/staff` — Staff Workspace Overview
- **Route path:** `/staff`
- **Route file path:** `src/app/(staff)/staff/page.tsx`
- **Route type / layout:** Protected (`staff/layout.tsx` → `ROLE_POLICIES.TABLES_AND_SESSIONS` = `["ADMIN", "STAFF"]`)
- **Target role(s) / access rules:** `ADMIN`, `STAFF`
- **Page purpose:** Intended landing workspace for front-of-house staff
- **Primary user actions:** None currently available (placeholder text only)
- **Data fetched / API endpoints used:** None
- **Current UI/styling state:** Phase 2 placeholder with hardcoded light colors (`#E5E7EB`, `#D80621`, `#222222`, `#6B7280`)
- **Current UX/mobile issues:** **High-priority dead-end:** tells staff that table management, sessions, and payments "will be implemented in upcoming phases" despite all three being live under `/admin/tables` and `/admin/table-sessions`
- **Recommended redesign action:** Redesign `/staff` into an operational Staff Overview with live open-session/unpaid-bill summary (reusing existing endpoints) and direct quick-action cards to Tables & QR and Table Sessions

### 2.13 `/kitchen` — Kitchen Dashboard (Primary)
- **Route path:** `/kitchen`
- **Route file path:** `src/app/(staff)/kitchen/page.tsx`
- **Route type / layout:** Protected (`kitchen/layout.tsx` → `ROLE_POLICIES.KITCHEN_OPERATIONS` = `["ADMIN", "KITCHEN"]`)
- **Target role(s) / access rules:** `ADMIN`, `KITCHEN` (`canManageStatus = ADMIN || KITCHEN`)
- **Page purpose:** Real-time Kitchen Display System (KDS) for advancing and cancelling orders
- **Primary user actions:** Filter queue (`ACTIVE`, `RECEIVED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED`, `ALL`), search by table, sort FIFO/newest, advance status (`Start Preparing` → `Mark Ready` → `Mark Served`), cancel order
- **Data fetched / API endpoints used:** Kitchen orders queue API (`10s` polling with incremental `updatedAfter`) + order status/cancel mutations
- **Current UI/styling state:** Legacy hardcoded light colors in `KitchenDashboard`, `CancelOrderDialog`, and `Suspense` fallback
- **Current UX/mobile issues:** Broken dark mode (especially impactful in dim kitchen environments); `CancelOrderDialog` uses custom modal without `Escape` key
- **Recommended redesign action:** Migrate `KitchenDashboard` and `CancelOrderDialog` to Stage 1 dark/light tokens, high-contrast status chips, and `<Dialog>`

### 2.14 `/kitchen/orders` — Kitchen Orders (Duplicate Route)
- **Route path:** `/kitchen/orders`
- **Route file path:** `src/app/(staff)/kitchen/orders/page.tsx`
- **Route type / layout:** Protected (`kitchen/layout.tsx` → `ROLE_POLICIES.KITCHEN_OPERATIONS` = `["ADMIN", "KITCHEN"]`)
- **Target role(s) / access rules:** `ADMIN`, `KITCHEN`
- **Page purpose:** Renders the exact same `<KitchenDashboard />` component and `Suspense` fallback as `/kitchen`
- **Primary user actions:** Identical to `/kitchen`
- **Data fetched / API endpoints used:** Identical to `/kitchen`
- **Current UI/styling state:** Identical to `/kitchen` (hardcoded light colors)
- **Current UX/mobile issues:** Route duplication with `/kitchen` (`KITCHEN_NAV_ITEMS` only links to `/kitchen`)
- **Recommended redesign action:** Keep as a redirect or alias if bookmarked, or consolidate cleanly so only one canonical kitchen route is surfaced in navigation

*(Note: `/api-docs` at `src/app/api-docs/page.tsx` is a dev-only Swagger UI route returning `404` in production and is out of scope for customer/staff UX.)*

---

## 3. Existing Component & Layout Architecture

### 3.1 Tokenized Stage 1 & Stage 2 Foundation (Already Modernized)
- **CSS & Theme System:** `src/app/globals.css`, `src/lib/theme/theme.ts`, `src/components/theme/theme-provider.tsx`, `src/components/theme/theme-toggle.tsx`
  - Uses `@custom-variant dark (&:where(.dark, .dark *))` and `@theme inline` exposing `--color-lc-*` utilities (`bg-lc-bg`, `bg-lc-surface`, `bg-lc-surface-elevated`, `text-lc-text`, `text-lc-text-secondary`, `border-lc-border`, `bg-lc-primary`, `bg-lc-primary-hover`, semantic `success`/`warning`/`error`/`info`).
  - `THEME_INIT_SCRIPT` runs before hydration in `src/app/layout.tsx` to prevent theme flash (`lc-theme-preference` in `localStorage`).
- **UI Primitives (`src/components/ui/`):** `button.tsx`, `input.tsx`, `label.tsx`, `select.tsx`, `textarea.tsx`, `form-field.tsx`, `card.tsx`, `badge.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `spinner.tsx`, `empty-state.tsx`, `page-header.tsx`.
- **Shared Layouts (`src/components/shared/`):**
  - `ProtectedRoleLayout` (`protected-role-layout.tsx`): Server auth/role gate wrapping `StaffShell` and rendering `AccessDeniedCard` for unauthorized roles.
  - `StaffShell` (`staff-shell.tsx`): Collapsible sticky desktop sidebar (`w-64` / `w-20`), grouped sections (`Main`, `Business`, `Administration`), sticky desktop breadcrumb header with `ThemeToggle`, and mobile top bar + `#mobile-staff-nav` collapsible drawer.
  - `ConfirmDeleteDialog` (`confirm-delete-dialog.tsx`) and `BrandWordmark` (`brand-wordmark.tsx`): Tokenized.
- **Stage 2 Dashboard:** `AdminDashboardOverview` (`src/features/admin/components/admin-dashboard-overview.tsx`) uses `PageContainer`, `PageHeader`, `Card`, `Skeleton`, `EmptyState`, and `Badge`.

### 3.2 Legacy Feature Components (Not Yet Migrated)
- `src/app/(auth)/login/page.tsx` + `src/features/auth/components/staff-login-form.tsx`
- `src/app/(staff)/staff/page.tsx`
- `src/features/orders/components/`: `customer-order-experience.tsx`, `order-review-dialog.tsx`, `order-confirmation-view.tsx`, `customer-order-tracker.tsx`, `kitchen-dashboard.tsx`, `cancel-order-dialog.tsx`
- `src/features/menu/components/`: `menu-overview-panel.tsx`, `category-manager.tsx`, `product-manager.tsx`
- `src/features/tables/components/`: `table-manager.tsx`, `table-qr-dialog.tsx`
- `src/features/table-sessions/components/`: `table-session-manager.tsx`, `open-session-dialog.tsx`, `session-detail-dialog.tsx`, `close-session-dialog.tsx`, `session-status-badge.tsx`
- `src/features/payments/components/`: `session-bill-dialog.tsx`, `payment-status-badge.tsx`
- `src/features/reports/components/`: `reports-dashboard.tsx`, `daily-revenue-chart.tsx`

---

## 4. Customer UX Audit (`/t/[qrToken]`, `/track/[token]`)

### Observed Flow & Strengths
- QR entry validates the table and active session cleanly and renders category sections with search/category filtering.
- Cart state and `trackingToken` stay in memory (`CustomerOrderExperience`) without persisting sensitive tracking tokens in `localStorage`.
- `OrderReviewDialog` uses a mobile-friendly bottom-sheet layout (`items-end`, `rounded-t-2xl`), and `CustomerOrderTracker` polls every 12s while visible and non-terminal, preserving the last known order on transient errors.

### Friction & Gaps
1. **No Product Detail View:** Menu cards truncate descriptions with `line-clamp-2` and display a fixed `80x80` (`h-20 w-20`) thumbnail. Customers cannot tap an item to read the full description, see a larger image, or adjust quantity in a focused detail sheet. *(Note: Inspected `PublicMenuProduct` has no modifier/options model — do not invent unsupported options.)*
2. **No Theme Support:** Hardcoded `#F5F5F5`, `#FFFFFF`, `#222222`, `#6B7280`, `#D80621` throughout `CustomerOrderExperience`, `OrderReviewDialog`, `OrderConfirmationView`, and `CustomerOrderTracker`, plus no `ThemeToggle` in the public header.
3. **Custom Modal Accessibility:** `OrderReviewDialog` implements a custom `fixed inset-0` backdrop rather than `<Dialog>`, missing standardized `Escape`-key handling and focus-ring/token consistency.
4. **Sticky Cart Clearance:** Ensure sufficient bottom padding on mobile so the `fixed inset-x-0 bottom-0` cart bar never obscures the last menu item.

---

## 5. Kitchen UX Audit (`/kitchen`, `/kitchen/orders`)

### Observed Flow & Strengths
- Practical KDS filtering (`ACTIVE`, `RECEIVED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED`, `ALL`), table search, and FIFO/Newest sorting.
- Incremental `updatedAfter` polling (`10_000ms`) pauses on hidden tabs and surfaces retry banners cleanly.
- Action buttons use `h-11` (`44px` height), meeting touch-target guidelines for tablet/kitchen touchscreens.

### Friction & Gaps
1. **No Dark Mode:** Kitchens are often dimly lit or high-glare; hardcoded `#FFFFFF` / `#F5F5F5` / `#FEF3C7` / `#D80621` surfaces ignore the user's dark theme preference.
2. **Tablet & Mobile Queue Density:** Active queue switches directly from 1-column stack (`< lg`) to 3-column Kanban (`lg:grid-cols-3`). On `768px`–`820px` tablets, a long single-column stack requires heavy scrolling between `Received`, `Preparing`, and `Ready`. Adding status tab/pill quick-jumpers or a 2-column tablet grid improves scan speed.
3. **Custom Cancel Modal:** `CancelOrderDialog` uses a custom overlay without `Escape`-key handling or Stage 1 tokens.
4. **Duplicate Route:** `/kitchen/orders` duplicates `/kitchen` identically.

---

## 6. Staff UX Audit (`/staff`, `/admin/tables`, `/admin/table-sessions`)

### Observed Flow & Strengths
- `TableSessionManager` already provides a responsive split (`hidden md:block` desktop table vs `md:hidden` mobile cards).
- `SessionBillDialog` includes a clear two-step payment confirmation, `Idempotency-Key` protection, and itemized order breakdown excluding cancelled orders.
- `OpenSessionDialog` automatically filters out tables that already have an open session.

### Friction & Gaps
1. **Broken `/staff` Landing Page:** `/staff` displays a Phase 2 placeholder stating table management, sessions, and payments "will be implemented in upcoming phases", with zero links to `/admin/tables` or `/admin/table-sessions`.
2. **Misleading `Payments` Nav Item:** `STAFF_NAV_ITEMS` lists `Payments` (`/staff/payments`) as disabled `"Soon"`, even though staff record payments via `SessionBillDialog` inside `/admin/table-sessions`.
3. **Legacy Styling & Stale Copy:** All table, session, and payment views/dialogs use hardcoded light-only hex colors; `SessionDetailDialog` and `CloseSessionDialog` still contain `"deferred to Phase 9.1"` copy.
4. **Route Naming Ergonomics:** Staff-accessible routes live under `/admin/tables` and `/admin/table-sessions`, which works under `ROLE_POLICIES.TABLES_AND_SESSIONS` but reinforces why `/staff` must act as a clear operational launchpad.

---

## 7. Administrator UX Audit (`/admin`, `/admin/menu*`, `/admin/reports`)

### Observed Flow & Strengths
- `StaffShell` and `AdminDashboardOverview` (Stage 2) establish a clean, tokenized SaaS shell with `Main` / `Business` / `Administration` navigation groups, breadcrumbs, theme switcher, and loading skeletons.
- `ReportsDashboard` enforces backend-driven metrics with `daily`/`weekly`/`monthly`/`custom` presets and explicit error/empty states.

### Friction & Gaps
1. **Visual Whiplash Between Pages:** Navigating from tokenized `/admin` to `/admin/menu`, `/admin/menu/categories`, `/admin/menu/products`, `/admin/tables`, `/admin/table-sessions`, or `/admin/reports` switches abruptly from `#0F172A`/`#C62828` Stage 1/2 styling to hardcoded `#FFFFFF`/`#F5F5F5`/`#D80621` styling.
2. **Disabled Nav Items:** `Payments` (`/admin/payments`) and `Staff Management` (`/admin/staff`) appear in the sidebar as disabled `"Soon"` items.
3. **Reports Chart on Mobile:** `DailyRevenueChart` enforces `min-w-[520px]` inside `overflow-x-auto`, requiring horizontal scrolling on phones (`360px`–`430px`).
4. **Product & Category Forms:** Inline create/edit forms sit above or beside long lists without collapsible mobile panels, increasing vertical scroll on phones.

---

## 8. Responsive Design Findings

| Breakpoint Tier | Widths | Current Strengths | Current Issues & Recommendations |
| :--- | :--- | :--- | :--- |
| **Phone** | `360px`, `390px`, `430px` | `CustomerOrderExperience` sticky bottom cart bar; `OrderReviewDialog` bottom sheet; `TableSessionManager` mobile card view (`md:hidden`); `KitchenDashboard` `h-11` buttons | `StaffShell` uses top-left hamburger drawer (`#mobile-staff-nav`) instead of thumb-friendly bottom nav; `DailyRevenueChart` (`min-w-[520px]`) scrolls horizontally; `ProductManager`/`CategoryManager` multi-input filter + form stack creates long scroll; `CustomerOrderExperience` needs product detail sheet |
| **Tablet** | `768px`, `820px`, `1024px` | `TableSessionManager` switches to table at `md` (`768px`); `KitchenDashboard` 3-col grid at `lg` (`1024px`) | `768px`–`1023px` tablets get the mobile header drawer instead of a compact rail or bottom bar, and `KitchenDashboard` stacks all 3 active columns vertically at `768px`–`820px`; recommend 2-col or segmented status filter on `md` |
| **Desktop** | `1280px`, `1440px` | `StaffShell` sticky collapsible sidebar (`w-64`/`w-20`) + breadcrumb header + `AdminDashboardOverview` KPI grid (`xl:grid-cols-4`) | Legacy feature pages lack `PageContainer` max-width/spacing consistency and Stage 1 `Card` elevation |

---

## 9. Light / Dark Theme Findings

- **Root Cause:** `src/app/globals.css` defines complete light/dark tokens (`--lc-primary: #c62828`, `--lc-bg: #f8fafc` / `#0f172a`, `--lc-surface: #ffffff` / `#1e293b`, etc.), and `RootLayout` applies `.dark` on `<html>`. However, only `StaffShell`, `AdminDashboardOverview`, `src/app/page.tsx`, `src/components/ui/*`, and `src/components/shared/*` consume `--lc-*` tokens.
- **Brand Red Drift:** Stage 1 specifies `#C62828` (`--lc-primary`) and `#A91F1F` (`--lc-primary-hover`), whereas un-migrated files still hardcode `#D80621`.
- **Broken Dark Mode Surfaces:** Every legacy page/component hardcodes `bg-white`, `bg-[#F5F5F5]`, `border-[#E5E7EB]`, `text-[#222222]`, `text-[#6B7280]`, `bg-[#FEF3C7]`, `text-[#166534]` — rendering bright white cards on `#0F172A` dark backgrounds.
- **Missing Public Theme Toggle:** `/login`, `/t/[qrToken]`, and `/track/[token]` have no `ThemeToggle`, so users cannot switch themes on public or login screens.

---

## 10. Unnecessary Content Analysis

| Location | Unnecessary / Stale Content | Recommendation |
| :--- | :--- | :--- |
| `src/app/(staff)/staff/page.tsx` | Phase 2 placeholder paragraph claiming tables, sessions, and payments "will be implemented in upcoming phases" | Replace with live Staff Overview + quick actions |
| `src/features/auth/components/staff-login-form.tsx` | Success message: "Protected staff workspace routes will be connected in the next phase." | Replace with clean redirect/workspace status copy |
| `src/features/table-sessions/components/session-detail-dialog.tsx` & `close-session-dialog.tsx` | Copy referencing `"deferred to Phase 9.1"` | Remove phase numbers; use plain operational copy ("Record full payment before closing session") |
| `src/features/auth/navigation.ts` | Disabled `"Soon"` sidebar items (`Payments`, `Staff Management`) with no backed routes | Hide or omit unimplemented routes in production nav, or link `Payments` guidance to `Table Sessions` |
| `src/app/(staff)/kitchen/orders/page.tsx` | Exact duplicate of `/kitchen` | Consolidate to `/kitchen` (redirect `/kitchen/orders` → `/kitchen` if kept for compatibility) |
| `src/features/orders/components/customer-order-experience.tsx` | Verbose helper/status banners can be condensed into compact chips | Keep operational table/session badge concise; move full product descriptions into Product Detail Sheet |

---

## 11. Existing & Recommended Navigation Structures

### Existing Navigation (`src/features/auth/navigation.ts` + `StaffShell`)
- **Customer (`/t/[qrToken]`, `/track/[token]`):** No global nav; sticky bottom cart bar on ordering page; inline/route link to order tracker.
- **Kitchen (`KITCHEN_NAV_ITEMS`):** 1 item (`Kitchen Queue` → `/kitchen`) inside full `StaffShell` sidebar/drawer.
- **Staff (`STAFF_NAV_ITEMS`):** 4 items (`Overview` → `/staff`, `Tables & QR` → `/admin/tables`, `Table Sessions` → `/admin/table-sessions`, `Payments` → disabled).
- **Admin (`ADMIN_NAV_ITEMS`):** 7 items across 3 groups (`Main`: Overview, Menu, Tables & QR, Table Sessions; `Business`: Payments [disabled], Reports; `Administration`: Staff Management [disabled]).

### Recommended Role-Specific Navigation (Mobile-First + Tablet/Desktop)
- **Customer:**
  - Top compact header: `BrandWordmark` + Table number pill + `ThemeToggle` (+ `Active Order` pill when tracking token exists in session).
  - Horizontal scrollable category pills for fast menu jumping.
  - Sticky bottom Cart Bar (`Review Order • N items • $XX.XX`) — no multi-tab bottom nav needed.
- **Kitchen:**
  - Mobile (`< 768px`): Compact top header (`ThemeToggle`, sign-out, live polling badge) + **bottom quick-filter bar** (`Active`, `Preparing`, `Ready`, `History`) so kitchen staff never open a hamburger drawer.
  - Tablet/Desktop (`>= 768px`): Minimal top bar or collapsible rail maximizing KDS screen real estate for order cards.
- **Staff:**
  - Mobile (`< 1024px`): **3-item bottom navigation bar**: `Overview` (`/staff`), `Tables` (`/admin/tables`), `Sessions` (`/admin/table-sessions`), with secondary actions (profile, `ThemeToggle`, logout) in compact top header.
  - Tablet/Desktop (`>= 1024px`): `StaffShell` sidebar with only active working routes (omit disabled `Payments` `"Soon"`).
- **Administrator:**
  - Mobile (`< 1024px`): **4-item bottom navigation bar** for primary destinations: `Overview` (`/admin`), `Menu` (`/admin/menu`), `Sessions` (`/admin/table-sessions`), `Reports` (`/admin/reports`), plus a `More` sheet/drawer for `Tables & QR` (`/admin/tables`), `Kitchen` (`/kitchen`), theme, and logout.
  - Tablet/Desktop (`>= 1024px`): Preserve Stage 2 `StaffShell` grouped sidebar (`Main`, `Business`, `Administration`), removing non-functional `"Soon"` items until implemented.

---

## 12. User-Flow Diagrams (Mermaid)

### Flow 1: Customer QR Ordering
```mermaid
flowchart TD
    A["Scan Table QR (/t/qrToken)"] --> B{"Valid Table & Open Session?"}
    B -- No --> C["Show Unavailable / Ask Staff State"]
    B -- Yes --> D["Browse Menu & Category Filters"]
    D --> E["Tap Product -> Product Detail Sheet (Recommended)"]
    E --> F["Select Quantity & Add to Cart"]
    D --> F
    F --> G["Sticky Bottom Cart Bar"]
    G --> H["Open Order Review Dialog"]
    H --> I{"Confirm & Submit?"}
    I -- Cancel --> D
    I -- Submit --> J["POST /api/public/orders"]
    J --> K["Order Confirmation View (Order Number & Tracking Token)"]
```

### Flow 2: Customer Order Tracking
```mermaid
flowchart TD
    A["Open /track/token or Tap Track Order"] --> B["GET /api/public/orders/token"]
    B --> C{"Order Found?"}
    C -- No --> D["Error State + Retry Button"]
    C -- Yes --> E["Display Progress: Received -> Preparing -> Ready -> Served"]
    E --> F{"Terminal Status (Served/Cancelled)?"}
    F -- Yes --> G["Stop Polling & Show Final State"]
    F -- No --> H{"Tab Visible?"}
    H -- Yes --> I["Poll Every 12s"]
    H -- No --> J["Pause Polling Until Visible"]
    I --> B
    J --> B
```

### Flow 3: Kitchen Order Processing
```mermaid
flowchart TD
    A["Open /kitchen (ADMIN or KITCHEN)"] --> B["Load Queue & Poll Every 10s (updatedAfter)"]
    B --> C["Filter: Active / Status / Table Search / Sort"]
    C --> D["Received Card"]
    D --> E["Tap Start Preparing"]
    E --> F["Preparing Card"]
    F --> G["Tap Mark Ready"]
    G --> H["Ready Card"]
    H --> I["Tap Mark Served"]
    D --> J["Cancel Order Dialog (Optional Reason)"]
    F --> J
```

### Flow 4: Staff Table-Session Open & Management
```mermaid
flowchart TD
    A["Staff Login (/login) -> Staff Overview (/staff)"] --> B["Tables & QR (/admin/tables) or Sessions (/admin/table-sessions)"]
    B --> C["Click Open Session"]
    C --> D["OpenSessionDialog (Filters Out Already-Open Tables)"]
    D --> E["Select Active Table & Confirm"]
    E --> F["Session Active (OPEN) - Customers Can Order via Table QR"]
    F --> G["Open SessionDetailDialog to Inspect Orders"]
```

### Flow 5: Staff Payment Recording & Session Closure
```mermaid
flowchart TD
    A["Table Sessions (/admin/table-sessions)"] --> B["Select OPEN Session"]
    B --> C["Open SessionBillDialog"]
    C --> D["Review Non-Cancelled Orders & Total"]
    D --> E["Select Payment Method & Amount"]
    E --> F["Two-Step Confirmation (Idempotency-Key)"]
    F --> G["Payment Recorded (PAID)"]
    G --> H["Open CloseSessionDialog"]
    H --> I["Confirm Close Session -> Status CLOSED"]
```

### Flow 6: Admin Menu & Table/QR Management
```mermaid
flowchart TD
    A["Admin Overview (/admin)"] --> B["Menu Hub (/admin/menu)"]
    B --> C["Categories (/admin/menu/categories)"]
    B --> D["Products (/admin/menu/products)"]
    C --> E["Create / Edit / Delete Category"]
    D --> F["Create / Edit / Upload Image / Toggle Availability / Delete"]
    A --> G["Tables & QR (/admin/tables)"]
    G --> H["Create / Edit / Delete Table"]
    G --> I["TableQrDialog: Preview, Copy URL, Download PNG"]
```

### Flow 7: Admin Reports & Dashboard
```mermaid
flowchart TD
    A["Admin Overview (/admin)"] --> B["View Daily KPIs, Active Kitchen, Open Sessions"]
    B --> C["Navigate to Reports (/admin/reports)"]
    C --> D["Select Preset: Daily / Weekly / Monthly / Custom"]
    D --> E["Fetch Phase 10.1 Reports API"]
    E --> F["Inspect Summary KPIs, DailyRevenueChart, Top Products & Payment Breakdown"]
```

---

## 13. Prioritized Usability Issues

| Priority | Issue | Location(s) | Classification |
| :--- | :--- | :--- | :--- |
| **Critical** | `/staff` is a Phase 2 placeholder dead-end with no navigation to active table/session workflows | `src/app/(staff)/staff/page.tsx` | **Visual/Interaction (Frontend-only)** |
| **High** | Hardcoded light-only colors break dark mode across 15+ feature/auth/public components and `Suspense` fallbacks | `login`, `customer-order-*`, `kitchen-dashboard`, `menu/*`, `tables/*`, `table-sessions/*`, `payments/*`, `reports/*` | **Visual/Interaction (Frontend-only)** |
| **High** | Customer menu lacks a Product Detail Sheet/Modal (descriptions truncated via `line-clamp-2`) | `src/features/orders/components/customer-order-experience.tsx` | **Visual/Interaction (Frontend-only)** *(for existing fields: image, name, description, price, qty)* |
| **High** | Disabled `"Soon"` sidebar items (`Payments`, `Staff Management`) confuse staff/admins while payment recording already lives in `Table Sessions` | `src/features/auth/navigation.ts`, `StaffShell` | **Visual/Interaction (Frontend-only)** |
| **Medium** | Public pages (`/t/[qrToken]`, `/track/[token]`) and `/login` lack `ThemeToggle` | `src/app/(auth)/login/page.tsx`, `customer-order-experience.tsx`, `customer-order-tracker.tsx` | **Visual/Interaction (Frontend-only)** |
| **Medium** | 7 feature dialogs use custom `fixed inset-0` overlays instead of Stage 1 `<Dialog>` (missing standardized `Escape` handling and tokens) | `order-review`, `cancel-order`, `table-qr`, `open-session`, `session-detail`, `close-session`, `session-bill` | **Visual/Interaction (Frontend-only)** |
| **Medium** | No role-specific mobile bottom navigation bar for `STAFF`, `ADMIN`, or `KITCHEN` | `src/components/shared/staff-shell.tsx` | **Visual/Interaction (Frontend-only)** |
| **Medium** | `DailyRevenueChart` (`min-w-[520px]`) forces horizontal scrolling on phones; tablet KDS (`768px`–`1023px`) stacks 3 columns into 1 long column | `daily-revenue-chart.tsx`, `kitchen-dashboard.tsx` | **Visual/Interaction (Frontend-only)** |
| **Low** | Stale Phase copy (`"next phase"`, `"Phase 9.1"`) and duplicate `/kitchen/orders` route | `staff-login-form.tsx`, `session-detail-dialog.tsx`, `close-session-dialog.tsx`, `kitchen/orders/page.tsx` | **Visual/Interaction (Frontend-only)** |
| **Future / Optional** | Product customization options/modifiers (e.g., toppings, spice level) and standalone Staff Management page | Menu & Auth schemas/APIs | **Requires Backend Support** |

---

## 14. Recommended Redesign Roadmap

1. **Stage UI-2: Public & Customer Mobile-First Redesign** — Tokenize `/login`, `/t/[qrToken]`, and `/track/[token]`; add `ThemeToggle`; add Customer **Product Detail Sheet**; migrate `OrderReviewDialog` to Stage 1 `<Dialog>`.
2. **Stage UI-3: Role-Specific Mobile Navigation & Staff Workspace** — Add mobile bottom navigation bar in `StaffShell` (role-tailored for `ADMIN`, `STAFF`, `KITCHEN`); replace `/staff` placeholder with live Staff Overview; clean up `"Soon"` nav items and duplicate `/kitchen/orders`.
3. **Stage UI-4: Kitchen Display System (KDS) & Operations Tokenization** — Tokenize `KitchenDashboard`, `CancelOrderDialog`, `TableManager`, `TableQrDialog`, `TableSessionManager`, session dialogs, and `SessionBillDialog`; remove `"Phase 9.1"` copy; optimize `768px`–`1024px` tablet KDS layout.
4. **Stage UI-5: Admin Menu & Reports Polish** — Tokenize `MenuOverviewPanel`, `CategoryManager`, `ProductManager`, `ReportsDashboard`, and `DailyRevenueChart` using `--lc-*` chart/surface tokens and responsive mobile forms/charts.

---

## 15. Components That Can Be Reused

- `src/components/ui/*`: `Button`, `Input`, `Label`, `Select`, `Textarea`, `FormField`, `Card`, `Badge`, `Dialog`, `DropdownMenu`, `Spinner`, `EmptyState`, `PageHeader`
- `src/components/theme/*`: `ThemeProvider`, `ThemeToggle`
- `src/components/shared/*`: `ProtectedRoleLayout`, `StaffShell` (extend with mobile bottom nav), `BrandWordmark`, `AccessDeniedCard`, `ConfirmDeleteDialog`
- `src/features/admin/components/admin-dashboard-overview.tsx` (already Stage 2 tokenized)

---

## 16. Components / Layouts That Need Redesign or Token Migration

- **Auth & Public:** `src/app/(auth)/login/page.tsx`, `staff-login-form.tsx`, `src/app/t/[qrToken]/page.tsx`, `src/app/track/[token]/page.tsx`, `customer-order-experience.tsx`, `order-review-dialog.tsx`, `order-confirmation-view.tsx`, `customer-order-tracker.tsx`
- **Staff & Operations:** `src/app/(staff)/staff/page.tsx`, `src/app/(staff)/kitchen/page.tsx`, `src/app/(staff)/kitchen/orders/page.tsx`, `kitchen-dashboard.tsx`, `cancel-order-dialog.tsx`, `table-manager.tsx`, `table-qr-dialog.tsx`, `table-session-manager.tsx`, `open-session-dialog.tsx`, `session-detail-dialog.tsx`, `close-session-dialog.tsx`, `session-status-badge.tsx`, `session-bill-dialog.tsx`, `payment-status-badge.tsx`
- **Admin Modules:** `menu-overview-panel.tsx`, `category-manager.tsx`, `product-manager.tsx`, `reports-dashboard.tsx`, `daily-revenue-chart.tsx`
- **Navigation:** `src/features/auth/navigation.ts`, mobile section of `src/components/shared/staff-shell.tsx`

---

## 17. Recommendations Requiring Backend Work

The vast majority of UX, theme, navigation, and responsive improvements are **frontend-only**. Only the following optional product enhancements would require backend schema/API changes:
1. **Product Options / Modifiers:** `PublicMenuProduct` currently exposes only product-level fields (`name`, `description`, `price`, `imageUrl`, `isAvailable`). Supporting size/topping/modifier selections would require new Prisma models, admin CRUD, and public order validation.
2. **Staff Account Management (`/admin/staff`):** Adding user creation, role updates, or deactivation UI requires staff management API endpoints and RBAC rules.
3. **Standalone Payments Ledger (`/admin/payments`):** Currently payments are scoped per `TableSession` (`SessionBillDialog`); a dedicated cross-session payments table would require a paginated payments listing endpoint.

---

## 18. Browser Testing Performed and Limitations

- **Method Used:** **Static source-code inspection only.**
- **Browser Testing Performed:** **None.** No headless browser, Playwright/Cypress visual runner, or live viewport/DOM inspection was executed during Stage 1.
- **Limitations & Next Verification Needed:** Exact computed contrast ratios, keyboard tab-order focus traps, `overflow-x` clipping on real `360px`/`390px`/`768px` viewports, and dark-mode screenshot parity must be verified in a live browser during implementation Stages UI-2 through UI-5.

---

## 19. Files Inspected

- **Global / Layouts / Shared:** `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/lib/theme/theme.ts`, `src/components/theme/theme-provider.tsx`, `src/components/theme/theme-toggle.tsx`, `src/components/shared/protected-role-layout.tsx`, `src/components/shared/staff-shell.tsx`, `src/components/shared/brand-wordmark.tsx`, `src/components/shared/access-denied-card.tsx`, `src/components/shared/confirm-delete-dialog.tsx`, and all primitives in `src/components/ui/`.
- **Route Pages & Layouts:** `src/app/(auth)/login/page.tsx`, `src/app/t/[qrToken]/page.tsx`, `src/app/track/[token]/page.tsx`, `src/app/api-docs/page.tsx`, `src/app/(staff)/staff/layout.tsx`, `src/app/(staff)/staff/page.tsx`, `src/app/(staff)/kitchen/layout.tsx`, `src/app/(staff)/kitchen/page.tsx`, `src/app/(staff)/kitchen/orders/page.tsx`, `src/app/(staff)/admin/(admin-only)/layout.tsx`, `src/app/(staff)/admin/(admin-only)/page.tsx`, `src/app/(staff)/admin/(admin-only)/menu/page.tsx`, `src/app/(staff)/admin/(admin-only)/menu/categories/page.tsx`, `src/app/(staff)/admin/(admin-only)/menu/products/page.tsx`, `src/app/(staff)/admin/(admin-only)/reports/page.tsx`, `src/app/(staff)/admin/tables/layout.tsx`, `src/app/(staff)/admin/tables/page.tsx`, `src/app/(staff)/admin/table-sessions/layout.tsx`, `src/app/(staff)/admin/table-sessions/page.tsx`.
- **Feature Modules & Components:** `src/features/auth/navigation.ts`, `src/features/auth/permissions.ts`, `src/features/auth/components/staff-login-form.tsx`, `src/features/admin/components/admin-dashboard-overview.tsx`, `src/features/orders/components/customer-order-experience.tsx`, `order-review-dialog.tsx`, `order-confirmation-view.tsx`, `customer-order-tracker.tsx`, `kitchen-dashboard.tsx`, `cancel-order-dialog.tsx`, `src/features/menu/components/menu-overview-panel.tsx`, `category-manager.tsx`, `product-manager.tsx`, `src/features/tables/components/table-manager.tsx`, `table-qr-dialog.tsx`, `src/features/table-sessions/components/table-session-manager.tsx`, `open-session-dialog.tsx`, `session-detail-dialog.tsx`, `close-session-dialog.tsx`, `session-status-badge.tsx`, `src/features/payments/components/session-bill-dialog.tsx`, `payment-status-badge.tsx`, `src/features/reports/components/reports-dashboard.tsx`, `daily-revenue-chart.tsx`.

---

## 20. Confirmation of Read-Only Audit

No application source files (`src/`), styles, schemas, tests, or `package.json` files were modified, refactored, or deleted during this stage. The only file created is this audit document: `docs/ui-ux/phase-ui-1-complete-ux-audit-and-user-flow-mapping.md`.
