# Phase 15 — ADMIN Business Settings Management

## 1. Architecture Inspected
- `prisma/schema.prisma` — No business settings table existed previously.
- `src/lib/config/public-business.ts` — Static TypeScript config holding confirmed details (`Little Canada`, `Unity University, Addis Ababa 1000`, `0988984865`, `https://www.tiktok.com/@little.canada16`, `https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27`, Mon–Sat 7 AM–8 PM, Sun 8 AM–5 PM).
- `next.config.ts` — Next.js 16 with `cacheComponents: true` and `partialPrefetching: true`.
- Public display components: `public-footer.tsx`, `contact-hours-section.tsx`, and `src/app/(public)/contact/page.tsx`.
- Admin auth & navigation: `ROLE_POLICIES.SYSTEM_ADMIN`, `admin/(admin-only)/layout.tsx`, `ADMIN_NAV_ITEMS`, and `StaffShell`.

---

## 2. Database Changes
- Added single-row `BusinessSettings` model (`business_settings` table, `id = "default"`) to `prisma/schema.prisma`.
- Applied non-destructively via `npx prisma db push` (existing data preserved) and regenerated Prisma Client (`7.10.1`).
- Stores general info, location & map URLs, weekly opening hours (`Json` array of 7 structured days with 24h `openTime`/`closeTime` and `isClosed`), social links, optional branding asset URL references (`logoUrl`, `coverImageUrl`), and `isTemporarilyClosed`.
- Initialized automatically from confirmed defaults on first read (`getOrSeedBusinessSettings`).

---

## 3. ADMIN Settings Functionality (`/admin/settings/business`)
- Organized into 6 clear sections:
  1. **General Information** (name, tagline, phone, optional email, short description, about intro)
  2. **Location Information** (address, Google Maps directions URL, optional embed URL)
  3. **Opening Hours** (independent open/closed toggle + 24h time pickers for all 7 days)
  4. **Social Media & Messaging** (TikTok, optional Instagram/Facebook, optional WhatsApp number & message)
  5. **Branding Asset References** (optional safe relative path or HTTPS URL for logo/cover image)
  6. **Operating Status** (`isTemporarilyClosed` flag showing a public notice without disrupting historical QR ordering)
- Includes unsaved-changes badge + `beforeunload` warning, loading skeletons, retry state, and save success/error feedback.
- Added **Business Settings** (`/admin/settings/business`) under `Administration` in `ADMIN_NAV_ITEMS` and in Admin's mobile **More** sheet (hidden from `STAFF` and `KITCHEN`).

---

## 4. API Endpoints & Authorization
| Endpoint | Method | Policy | Notes |
|---|---|---|---|
| `/api/business-settings` | `GET` | Public | Returns `PublicBusinessSettingsDto` only (no internal `id`/`updatedAt`), `Cache-Control: no-store` |
| `/api/admin/business-settings` | `GET` | `SYSTEM_ADMIN` (`ADMIN`) | Returns full `BusinessSettingsDto` (`401` unauth, `403` `STAFF`/`KITCHEN`) |
| `/api/admin/business-settings` | `PATCH` | `SYSTEM_ADMIN` (`ADMIN`) | Zod-validated partial/full update, `assertSameOrigin` CSRF guard, `AuditLog` (`BUSINESS_SETTINGS_UPDATED`), `revalidatePath` on `/`, `/menu`, `/about`, `/gallery`, `/contact` |

---

## 5. Public Website Integration
- Updated the following Server Components to read `getPublicBusinessSettings()`:
  - `src/features/public-site/components/public-footer.tsx`
  - `src/features/public-site/components/contact-hours-section.tsx`
  - `src/app/(public)/contact/page.tsx`
- Existing Little Canada red, white, and charcoal design, light-mode theme, Contact banner, and Visit Us map were preserved untouched.

---

## 6. Caching & Revalidation
- Public API route sets `Cache-Control: no-store`.
- `PATCH /api/admin/business-settings` calls `revalidatePath()` for `/`, `/menu`, `/about`, `/gallery`, and `/contact` immediately after saving.

---

## 7. Security & Validation
- Rejects unsafe URL schemes (only `https://`, `http://`, and single-slash relative paths for asset references).
- Validates phone numbers, email format, WhatsApp digits, exact 7 unique opening-hour days, `HH:mm` format, and `closeTime > openTime` for open days.
- All admin mutations require `ADMIN` session cookie + `assertSameOrigin` and record `BUSINESS_SETTINGS_UPDATED` in `AuditLog`.

---

## 8. Requirement Classification
| Requirement | Status | Notes |
|---|---|---|
| Persistent `BusinessSettings` DB model | **IMPLEMENTED** | Pushed safely to PostgreSQL |
| `/admin/settings/business` sectioned UI | **IMPLEMENTED** | Responsive, light-mode, unsaved-change indicator |
| `ADMIN`-only APIs & public read endpoint | **IMPLEMENTED** | `401` unauth, `403` `STAFF`/`KITCHEN`, CSRF check |
| Public footer, Visit Us, Contact integration | **IMPLEMENTED** | Updates appear via `revalidatePath` |
| Direct file upload for logo/cover image | **NOT IMPLEMENTED** | Only safe URL/path references supported; dedicated branding upload endpoint not added |
| `AuditLog` recording on updates | **IMPLEMENTED** | Logs `BUSINESS_SETTINGS_UPDATED` with updated field names |

---

## 9. Automated Test Results
- `npx tsc --noEmit` — **Passed** (`exit 0`)
- `npm run lint` — **Passed** (`exit 0`)
- `npm run test:business-settings` (live PostgreSQL) — *verified below*
- `npm run test:nav` (live PostgreSQL) — *verified below*
- `npm run test:staff-management` (live PostgreSQL) — *verified below*
