# Little Canada — About Preview: Three-Image Layout Refinement

**Completion Date:** December 19, 2026  
**Project Directory:** `C:\Users\biniy\Desktop\Dev\Little-Canada`

---

## 1. Inspected Image Dimensions, Aspect Ratios & Asset Paths

All three uploaded photographs were copied to `public/images/about/` and inspected directly from their WebP (`VP8X`) headers:

| File | Subject | Dimensions | Aspect Ratio | Orientation | File Size |
| :--- | :--- | :---: | :---: | :--- | :---: |
| `public/images/about/little-canada-patio.webp` | Sunlit outdoor patio, Canadian city banners (Saskatoon, Montréal, Québec City), maple leaves, booths & chairs | `287 × 510` | `0.563` (~`9:16`) | Tall portrait | `33,154 B` |
| `public/images/about/little-canada-counter.webp` | Café interior, red-brick counter, staff behind counter, white dining table, red leather booths | `382 × 510` | `0.749` (~`3:4`) | Portrait | `29,798 B` |
| `public/images/about/little-canada-pizza-table.webp` | Pizza on wooden board, slice on white plate, cutlery, ketchup & French's mustard | `382 × 510` | `0.749` (~`3:4`) | Portrait | `29,738 B` |

---

## 2. Composition & Cropping Decisions

Because **all three** source images are portrait orientation (`0.563`, `0.749`, `0.749`) with modest pixel widths (`287–382px`), forcing them into wide landscape slots would crop important details and enlarge them past native resolution.

### Tablet & Desktop (`>= 640px`, `max-w-[640px]`)
Staggered three-portrait editorial trio (`grid-cols-[0.82fr_1.28fr_0.88fr] items-center gap-3.5 lg:gap-4`):
- **Left (`little-canada-patio.webp`):** `aspect-[9/16]`, `object-cover object-center` — matches its `0.563` ratio closely so the Canadian city banners, greenery, booths, and chairs remain intact.
- **Center — Dominant (`little-canada-counter.webp`):** `aspect-[3/4]`, `object-cover object-center` — largest tile visually and highest-relevance café interior subject matching Little Canada's red/white/charcoal identity.
- **Right (`little-canada-pizza-table.webp`):** `aspect-[3/4]`, `object-cover object-center` — matches its `0.749` ratio closely so the full pizza board, plate, and cutlery stay uncropped.

All three tiles render **below their native pixel width** at desktop breakpoints, preventing blur or enlargement artifacts.

### Mobile (`< 640px`, `max-w-[382px]`)
- Dominant `little-canada-counter.webp` (`aspect-[3/4]`) on top.
- Supporting `little-canada-patio.webp` (`aspect-[3/4]`, `object-[center_42%]` to keep the Canadian city banners and booths framed) and `little-canada-pizza-table.webp` (`aspect-[3/4]`, `object-center`) side-by-side beneath (`grid-cols-2 gap-3`).

---

## 3. Files Modified and Created

### Modified
- `src/features/public-site/components/about-preview-section.tsx` — Replaced single placeholder frame with the responsive three-image portrait composition using `next/image` (`fill`, `loading="lazy"`, responsive `sizes`, descriptive `alt` text). Preserved the existing About eyebrow, heading, Canadian-red rule, copy, and `Discover Our Story` CTA.
- `src/app/(public)/page.tsx` — Removed the obsolete `hasAboutImage` prop and `ABOUT_PREVIEW_IMAGE_PATH` import.

### Created
- `public/images/about/little-canada-patio.webp`
- `public/images/about/little-canada-counter.webp`
- `public/images/about/little-canada-pizza-table.webp`
- `docs/phase-12-about-three-image-layout.md` — This completion report.

---

## 4. Validation Results

### Static Checks & Automated Tests
| Check | Result | Details |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **Passed** (`exit 0`) | 0 TypeScript errors |
| `npm run lint` | **Passed** (`exit 0`) | 0 ESLint errors, 0 warnings |
| `npm run test:design-system` | **Passed** (`exit 0`) | `5/5` tests passed |
| `npm run test:menu-ui` | **Passed** (`exit 0`) | `4/4` tests passed |

### Live HTTP / Asset Verification (`http://localhost:3000/`)
- `/images/about/little-canada-counter.webp`: **HTTP `200`**, present in HTML (`True`).
- `/images/about/little-canada-patio.webp`: **HTTP `200`**, present in HTML (`True`).
- `/images/about/little-canada-pizza-table.webp`: **HTTP `200`**, present in HTML (`True`).

### Production Build & Browser QA
- `npm run build` (`BypassSandbox: true`): **Failed (Environment)** (`exit 1`) due to the pre-existing Windows agent-shell Turbopack worker IPC panic on `globals.css.css` (`creating new process - node process exited before we could connect to it with exit code: 0`).
- **Live Chrome Browser QA:** Not executed in this turn (QA Chrome CDP on `127.0.0.1:9222` was not running).

---

## 5. Remaining Notes

1. Because the uploaded source photos are `287×510` and `382×510`, if higher-resolution originals are provided later, replacing the files in `public/images/about/` will automatically upgrade sharpness with zero code changes.
