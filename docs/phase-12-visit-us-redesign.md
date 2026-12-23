# Little Canada — Homepage Visit Us Section Redesign

**Completion Date:** December 23, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Google Maps Location Resolution

- **Supplied Directions Link:** `https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27`
- **Resolved Destination:** `https://www.google.com/maps/place/Little+Canada+Burger+and+Pizza/@9.0005993,38.8035075,17z/data=!3m1!4b1!4m6!3m5!1s0x164b8591d6829d0d:0x7648855880e08d06!8m2!3d9.000594!4d38.8060824!16s%2Fg%2F11z5321tzw`
- **Verified Coordinates:** `9.000594, 38.8060824` (`Little Canada Burger and Pizza`)
- **Embedded Google Map URL (no paid API key required):** `https://maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed` (verified HTTP `200 OK`)

---

## 2. Final Layout & Responsive Behavior

- **Desktop (`>= 1024px`, `lg:grid-cols-12 items-start`):**
  - **LEFT (`lg:col-span-5`):**
    - Eyebrow: `COME VISIT US`
    - Serif heading (`<h2>`, `font-serif`): `Find Us & Come Say Hello`
    - Intro: `We'd love to welcome you to Little Canada. Find us, check our opening hours, and come enjoy your favourites.`
    - Location with subtle pin icon
    - Conditional Contact (`tel:`, `mailto:`, `https://wa.me/...` only when configured)
    - Opening Hours (all 7 days `Monday`–`Sunday`, closed days highlighted in `text-lc-danger`)
    - Prominent Canadian-red `Get Directions` button linking to `https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27` (`target="_blank" rel="noopener noreferrer"`)
  - **RIGHT (`lg:col-span-7`):** Large responsive embedded Google Map (`lg:h-[560px]`, `rounded-2xl`, `loading="lazy"`, descriptive `title`, `referrerPolicy="no-referrer-when-downgrade"`).
- **Tablet (`640px–1023px`):** Stacks vertically so neither column becomes cramped (`sm:h-[420px]` map).
- **Mobile (`360px` / `390px`):** Vertical order:
  1. Heading & introduction
  2. Address & contact
  3. Opening hours
  4. `Get Directions` button (full width, `min-h-12`)
  5. Embedded Google Map (full width, `h-[340px]`)

---

## 3. Configuration Fields (`src/lib/config/public-business.ts`)

- `address.mapsUrl`: `"https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27"`
- `address.mapsEmbedUrl`: `"https://maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed"`
- `address.latitude`: `9.000594`
- `address.longitude`: `38.8060824`
- `address.street` / `city` / `postalCode` / `country`, `phone`, `whatsapp`, `email`, and `openingHours` remain empty until provided by the client (zero fabricated details).

---

## 4. Files Modified and Created

### Modified
- `src/lib/config/public-business.ts`
- `src/features/public-site/components/contact-hours-section.tsx`

### Created
- `docs/phase-12-visit-us-redesign.md` — This report

---

## 5. Validation Results

| Check | Result | Details |
| :--- | :--- | :--- |
| Resolve `https://maps.app.goo.gl/59ZJbXs3Z1sMoLa27` | **Passed** | Resolved to `Little Canada Burger and Pizza` (`9.000594, 38.8060824`) |
| Google Maps Embed HTTP Check | **Passed** (`200`) | `https://maps.google.com/maps?q=9.000594,38.8060824&z=17&output=embed` returned `200 OK` |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors, 0 warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:menu-ui` | **Passed** (`exit 0`) | `4/4` tests passed |
| Live SSR Check (`http://localhost:3000/`) | **Passed** (`200`) | Confirmed heading, `Get Directions` short link, Google Maps iframe embed, and zero fake `tel:` / `wa.me/` links |
