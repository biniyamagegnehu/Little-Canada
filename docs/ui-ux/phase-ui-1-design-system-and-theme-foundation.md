# UI/UX Stage 1 — Design System and Theme Foundation

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-06  
**Status:** Complete (Design tokens, light/dark theme system, reusable UI primitives, shared component updates, and verification complete)

---

## 1. Existing UI Architecture Assessment

- **Framework & Styling:** Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`).
- **Icons & Theme Packages:** No external icon library (`lucide-react`, etc.) or theme package (`next-themes`) is installed. Lightweight inline SVGs and a custom zero-dependency `ThemeProvider` + anti-flash script were used.
- **Previous State:** `src/app/globals.css` only defined `--background` / `--foreground`; shared components (`Button`, `Input`, `Label`, `StaffShell`, `ConfirmDeleteDialog`, `AccessDeniedCard`, `BrandWordmark`) used hardcoded light-mode hex values (`#D80621`, `#F5F5F5`, `#E5E7EB`, `#222222`, `#6B7280`) and lacked `Card`, `Badge`, `Select`, `Textarea`, `FormField`, `Dialog`, `DropdownMenu`, `Spinner`, `Skeleton`, `EmptyState`, `PageHeader`, and `PageContainer`.

---

## 2. Design Token Structure

Defined in `src/app/globals.css` using `:root` (light), `.dark` (dark), `@custom-variant dark (&:where(.dark, .dark *));`, and `@theme inline`:

- **Brand:** `--lc-primary` (`#C62828`), `--lc-primary-hover` (`#A91F1F`), `--lc-primary-active` (`#8E1919`), `--lc-primary-foreground` (`#FFFFFF`), `--lc-primary-soft`.
- **Light Surfaces & Text:** `--lc-bg` (`#F8FAFC`), `--lc-surface` (`#FFFFFF`), `--lc-surface-elevated` (`#FFFFFF`), `--lc-surface-muted` (`#F1F5F9`), `--lc-text` (`#111827`), `--lc-text-secondary` (`#64748B`), `--lc-border` (`#E2E8F0`).
- **Dark Surfaces & Text:** `--lc-bg` (`#0F172A`), `--lc-surface` (`#1E293B`), `--lc-surface-elevated` (`#273449`), `--lc-surface-muted` (`#162032`), `--lc-text` (`#F8FAFC`), `--lc-text-secondary` (`#94A3B8`), `--lc-border` (`#334155`).
- **Semantic Status:** `--lc-success*`, `--lc-warning*`, `--lc-danger*`, `--lc-info*` for both light and dark themes.
- **Scale & Motion:** `--lc-radius-sm/md/lg/xl`, `--lc-shadow-sm/md/lg`, `--lc-transition-fast`, `--lc-page-max-width`.

---

## 3. Files Created & Modified

**Created:**
- `src/lib/theme/theme.ts` — Theme types, storage key (`lc-theme-preference`), `resolveTheme()`, `getNextThemePreference()`, and `THEME_INIT_SCRIPT`.
- `src/components/theme/theme-provider.tsx` — `ThemeProvider` & `useTheme()` with safe default fallback for isolated SSR/unit tests.
- `src/components/theme/theme-toggle.tsx` — `ThemeToggle` (`cycle` and `segmented` variants).
- `src/components/ui/card.tsx`, `badge.tsx`, `select.tsx`, `textarea.tsx`, `form-field.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `spinner.tsx`, `empty-state.tsx`, `page-header.tsx`.
- `tests/design-system.test.ts` — Stage 1 unit tests.

**Modified:**
- `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- `src/components/ui/button.tsx`, `input.tsx`, `label.tsx`
- `src/components/shared/confirm-delete-dialog.tsx`, `brand-wordmark.tsx`, `access-denied-card.tsx`, `staff-shell.tsx`
- `tests/login-ui.test.ts` (updated `BrandWordmark` assertion from `#D80621` to `text-lc-primary`), `package.json` (`"test:design-system"`).

---

## 4. Theme Implementation & Persistence

- **Persistence:** `ThemeProvider` reads/writes `localStorage["lc-theme-preference"]` (`"light" | "dark" | "system"`), falling back to `window.matchMedia("(prefers-color-scheme: dark)")` when set to `"system"`.
- **Anti-Flash & Hydration:** `src/app/layout.tsx` sets `suppressHydrationWarning` on `<html>` and injects `THEME_INIT_SCRIPT` in `<head>` to apply `.dark` and `colorScheme` before first paint.
- **Accessibility:** `ThemeToggle` provides `role="group"` + `aria-pressed` (segmented) and descriptive `aria-label` (cycle), full keyboard navigation, and visible `focus-visible:outline-lc-primary` rings. `Dialog` supports `Escape` key dismissal, `DropdownMenu` supports `Escape` and outside-click dismissal, and `FormField` exposes `role="alert"` errors.

---

## 5. Verification Results

- `npm run test:design-system`: **5/5** passed
- `npm run test:login-ui`: **5/5** passed
- `npm run test:menu-ui`: **4/4** passed
- `npm run test:tables-ui`: **5/5** passed
- `npm run test:sessions-ui`: **7/7** passed
- `npm run test:orders-ui`: **5/5** passed
- `npm run test:kitchen-ui`: **4/4** passed
- `npm run test:payments-ui`: **6/6** passed
- `npm run test:reports-ui`: **5/5** passed
- `npm run test:nav`: **5/5** passed
- `npx tsc --noEmit`: passed (exit `0`)
- `npm run lint`: passed (`eslint`, `0` errors, `0` warnings)
- `npm run build`: passed (`next build`, `32/32` pages & routes built cleanly)

---

## 6. Scope & Remaining Notes

- **Backend & business logic:** No backend APIs, Prisma schemas, auth/RBAC policies, or order/payment/report business rules were modified.
- **Remaining work:** Feature-level pages/dialogs (`src/features/*/components/`) still retain Phase 3–10 hardcoded light palette classes and will be migrated to the Stage 1 token system in subsequent UI stages.
- **Live browser visual check:** Theme persistence and anti-flash behavior were verified via unit tests and SSR/build checks; live interactive browser inspection is recommended during Stage 2+.
