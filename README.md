# Little Canada

A QR-based table ordering and kitchen management system for a burger and pizza café, built as a modular monolith with Next.js App Router.

---

## 1. Project Overview

Little Canada enables café guests to scan a table QR code, browse the menu, and place orders directly from their phone, while giving staff and kitchen teams a unified interface to manage tables, active sessions, preparation queues, and payments.

> **Current status:** Phase 0 foundation complete (Next.js initialization, modular folder architecture, environment-variable validation, and coding conventions). Business features will be implemented in subsequent phases.

---

## 2. Technology Stack

- **Framework:** Next.js `16.4.6` (App Router, Turbopack)
- **Language:** TypeScript `^5` (strict mode)
- **UI Library:** React `19.3.0`
- **Styling:** Tailwind CSS `4.3.3`
- **Database & ORM:** PostgreSQL `18.6` + Prisma ORM `7.10.1` (`@prisma/adapter-pg` + `pg`)
- **Validation:** Zod `^4.6.7`
- **Linting:** ESLint `^9` (`eslint-config-next`)
- **Package Manager:** npm

---

## 3. Folder Architecture

```text
src/
├── app/                # Next.js App Router pages, layouts, and API Route Handlers
│   ├── (public)/       # Customer-facing QR ordering routes
│   ├── (auth)/         # Staff authentication routes
│   ├── (staff)/        # Staff, kitchen, and management dashboards
│   ├── api/            # HTTP Route Handlers
│   ├── layout.tsx      # Root layout and metadata
│   ├── page.tsx        # Root placeholder page
│   └── globals.css     # Global Tailwind CSS setup
├── components/         # Reusable cross-feature UI components
│   ├── ui/             # Base UI primitives (buttons, inputs, cards)
│   └── shared/         # Shared composite components (headers, status badges)
├── features/           # Domain-driven feature modules (modular monolith)
│   ├── auth/           # Staff authentication and sessions
│   ├── menu/           # Menu categories, items, and modifiers
│   ├── tables/         # Café tables and QR identifiers
│   ├── table-sessions/ # Active customer table sessions
│   ├── orders/         # Customer cart and order lifecycle
│   ├── kitchen/        # Kitchen queue and preparation status
│   └── payments/       # Payment recording and settlement
├── lib/                # Application-wide configuration and shared utilities
│   ├── config/         # Environment validation (`env.ts`)
│   ├── constants/      # App-wide constants (`app.ts`)
│   ├── errors/         # Base error classes and helpers (`app-error.ts`)
│   ├── utils/          # Generic helpers (`cn.ts`, `api-response.ts`)
│   └── validations/    # Shared Zod validation helpers (`common.ts`)
├── hooks/              # Reusable React hooks
├── types/              # Shared TypeScript contracts (`api.ts`)
└── styles/             # Additional shared stylesheets if needed
```

---

## 4. Prerequisites

- **Node.js:** v20+ (verified on `v24.22.0`)
- **npm:** v10+ (verified on `11.19.1`)

---

## 5. Installation

1. Clone or open the project directory:
   ```bash
   cd LittleCanada
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

---

## 6. Environment-Variable Setup

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env.local`)*
2. Update values as needed. Never commit `.env` or `.env.local` to version control.

### Variables

| Variable | Scope | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | Optional (defaults to `http://localhost:3000`) | Base URL of the application. |
| `DATABASE_URL` | Server-only | Required for DB queries | Runtime PostgreSQL connection URL (`localhost:5432/little_canada_dev` locally; Supabase Transaction Pooler `:6543?pgbouncer=true` in production). |
| `DIRECT_URL` | Server-only | Required for Prisma CLI migrations | Direct/session PostgreSQL connection URL (`localhost:5432/little_canada_dev` locally; Supabase Direct/Session `:5432` in production). |
| `AUTH_SECRET` | Server-only | Future (Phase 1.3+) | Session signing secret (min 32 chars when set). |
| `R2_ACCOUNT_ID` | Server-only | Future (Phase 1.3+) | Cloudflare R2 account ID for image storage. |
| `R2_ACCESS_KEY_ID` | Server-only | Future (Phase 1.3+) | Cloudflare R2 access key ID. |
| `R2_SECRET_ACCESS_KEY` | Server-only | Future (Phase 1.3+) | Cloudflare R2 secret access key. |
| `R2_BUCKET_NAME` | Server-only | Future (Phase 1.3+) | Cloudflare R2 bucket name. |
| `R2_PUBLIC_URL` | Server-only | Future (Phase 1.3+) | Public base URL for uploaded R2 assets. |

Environment variables are validated with Zod in `src/lib/config/env.ts` (`publicEnv` for browser-safe variables and `getServerEnv()` / `getRequiredDatabaseUrl()` for server-only variables).

### Local PostgreSQL & Prisma Setup

1. Ensure your local PostgreSQL 18.6 server is running on `localhost:5432` and the `little_canada_dev` database + dedicated `little_canada_app` role exist.
2. Add `DATABASE_URL` and `DIRECT_URL` to `.env.local` using your `little_canada_app` credentials.
3. Generate the Prisma Client and verify connectivity:
   ```bash
   npm run db:generate
   npm run db:test
   ```

---

## 7. Development Commands

Start the development server with Turbopack:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 8. Build and Lint Commands

- **Run ESLint:**
  ```bash
  npm run lint
  ```
- **Run TypeScript type-check:**
  ```bash
  npx tsc --noEmit
  ```
- **Run production build:**
  ```bash
  npm run build
  ```
- **Start production server (after building):**
  ```bash
  npm run start
  ```
- **Database & Prisma commands:**
  ```bash
  npm run db:format    # Format prisma/schema.prisma
  npm run db:validate  # Validate prisma/schema.prisma
  npm run db:generate  # Generate Prisma Client to src/generated/prisma
  npm run db:test      # Run SELECT 1 connectivity check against DATABASE_URL
  npm run db:verify    # Run database schema & integrity verification suite
  npx prisma migrate status  # Check applied migrations
  ```

---

## 9. Basic Coding Conventions

- **TypeScript:** `strict: true` is enabled. Avoid `any`; define explicit types and interfaces in `src/types/` or within the owning `src/features/<domain>/` folder. Always import using the `@/*` alias (`@/` maps to `src/`).
- **Naming:**
  - React components, types, and interfaces: `PascalCase`
  - Functions, hooks, and variables: `camelCase`
  - Application constants: `UPPER_SNAKE_CASE`
  - Non-component utility/config files: `kebab-case.ts`
- **Server vs. Client Components:** Default to React Server Components in `src/app/`. Add `"use client"` only to interactive leaf components that require browser state, event handlers, or effects.
- **API Route Handlers:** Place HTTP handlers in `src/app/api/`. Validate inputs with `parseWithSchema()` (`src/lib/validations/common.ts`) and return uniform responses using `jsonSuccess()` and `handleApiError()` (`src/lib/utils/api-response.ts`).
- **Validation & Errors:** Use Zod schemas for all external inputs (request bodies, query params, env vars) and throw `AppError` (`src/lib/errors/app-error.ts`) for domain and HTTP errors.
- **UI Components:** Keep reusable UI primitives in `src/components/ui/` and use `cn()` (`src/lib/utils/cn.ts`) to compose Tailwind classes cleanly.
