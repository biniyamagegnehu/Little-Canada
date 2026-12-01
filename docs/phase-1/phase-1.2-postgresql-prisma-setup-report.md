# Phase 1.2 — PostgreSQL and Prisma 7 Setup Report

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Date:** 2026-12-01  
**Status:** Prisma 7 & Client Foundation Complete; Local DB Connectivity Test Pending `.env.local` Credentials

---

## 1. PostgreSQL Installation & Version

- **PostgreSQL Version:** `18.6` (`psql (PostgreSQL) 18.6` at `C:\Program Files\PostgreSQL\18\bin\psql.exe`)
- **Host & Port:** `localhost:5432` (listening on PID `4920`)
- **Authentication:** Password authentication enabled (`fe_sendauth: no password supplied` when tested without credentials)
- **Docker:** Not used (existing local Windows PostgreSQL 18.6 installation is used directly).

---

## 2. Database Name & Application Role

- **Database Name:** `little_canada_dev`
- **Application Role:** Dedicated non-superuser role (e.g., `little_canada_app`) created locally by the user with ownership/privileges scoped to `little_canada_dev`.
- **Security:** No passwords are stored in source control, `.env.example`, or documentation.

---

## 3. Local Connection Architecture

- **Local Runtime (`DATABASE_URL`):** Connects directly to `localhost:5432/little_canada_dev` using the dedicated application role via `@prisma/adapter-pg` and `pg.Pool`.
- **Local Migrations (`DIRECT_URL`):** Connects directly to `localhost:5432/little_canada_dev` via `prisma.config.ts`.
- **Future Production (Supabase + Cloudflare Workers):**
  - `DATABASE_URL` -> Supabase Transaction Pooler (`:6543?pgbouncer=true`)
  - `DIRECT_URL` -> Supabase Direct or Session connection (`:5432`) for Prisma CLI migrations.

---

## 4. Prisma Package Versions

Installed in `package.json`:

| Package | Version | Role |
|---|---|---|
| `@prisma/client` | `^7.10.1` | Runtime Prisma Client |
| `@prisma/adapter-pg` | `^7.10.1` | PostgreSQL driver adapter for Prisma 7 |
| `pg` | `^8.23.1` | `node-postgres` driver |
| `prisma` (dev) | `^7.10.1` | Prisma CLI (`format`, `validate`, `generate`, `migrate`) |
| `@types/pg` (dev) | `^8.23.1` | TypeScript types for `pg` |
| `dotenv` (dev) | `^18.0.10` | Loads `.env.local` / `.env` in `prisma.config.ts` |
| `tsx` (dev) | installed | Executes TypeScript utility scripts (`scripts/test-db.ts`) |

---

## 5. Prisma Configuration

- **`prisma/schema.prisma`:**
  - `generator client`: `provider = "prisma-client"`, `output = "../src/generated/prisma"`
  - `datasource db`: `provider = "postgresql"` (no hardcoded URL in schema)
  - Minimal valid schema with no business models or tables.
- **`prisma.config.ts`:**
  - Loads `.env.local` first (then `.env`) via `dotenv`.
  - Configures `schema: "prisma/schema.prisma"` and `migrations.path: "prisma/migrations"`.
  - Supplies `datasource.url` from `DIRECT_URL ?? DATABASE_URL` when present so `prisma validate` and `prisma generate` succeed even before `.env.local` is created.
- **Ignores:** `/src/generated/prisma` is ignored in `.gitignore`, and `src/generated/**` is ignored in `eslint.config.mjs`.

---

## 6. Environment Variables & Purposes

Updated `.env.example` and `src/lib/config/env.ts`:

- `DATABASE_URL` (server-only, optional at build time): Application runtime PostgreSQL connection URL. Validated with Zod and accessed via `getRequiredDatabaseUrl()` at runtime.
- `DIRECT_URL` (server-only, optional at build time): Direct/session PostgreSQL connection URL for Prisma CLI migrations.
- `.env*` files remain ignored by Git (except `!.env.example`).

---

## 7. Prisma Client Integration

Created `src/lib/db/prisma.ts`:

- Exports `getPrismaClient()`, which:
  - Guards against browser execution (`typeof window !== "undefined"`).
  - Reads `DATABASE_URL` via `getRequiredDatabaseUrl()`.
  - Instantiates `pg.Pool` + `PrismaPg` + `PrismaClient` from `@/generated/prisma/client`.
  - Caches `Pool` and `PrismaClient` on `globalThis` in non-production environments to prevent duplicate connections during Next.js HMR.
- **Cloudflare Workers Note:** The `globalThis` singleton is for local Node.js development only. Cloudflare Workers require per-request `Pool`/`PrismaClient` lifecycle management (or Hyperdrive) and will be implemented and tested separately during deployment setup.

---

## 8. Commands for PostgreSQL & Prisma

- **Verify PostgreSQL availability:**
  ```powershell
  & "C:\Program Files\PostgreSQL\18\bin\psql.exe" --version
  Get-NetTCPConnection -LocalPort 5432 -State Listen
  ```
- **Format, validate, and generate Prisma Client:**
  ```bash
  npm run db:format
  npm run db:validate
  npm run db:generate
  ```
- **Test database connectivity (`SELECT 1`):**
  ```bash
  npm run db:test
  ```

---

## 9. Verification & Connectivity Results

| Check | Result | Notes |
|---|---|---|
| `psql --version` | Passed | `psql (PostgreSQL) 18.6` |
| Port `5432` check | Passed | Listening on `localhost:5432` (PID `4920`) |
| `npm run db:format` | Passed | Formatted `prisma/schema.prisma` |
| `npm run db:validate` | Passed | Schema valid |
| `npm run db:generate` | Passed | Generated Prisma Client `7.10.1` to `src/generated/prisma` |
| `npm run lint` | Passed | Exit code `0` |
| `npx tsc --noEmit` | Passed | Exit code `0` |
| `npm run build` | Passed | Production build succeeded |
| `npm run db:test` (`SELECT 1`) | **Pending `.env.local`** | `.env.local` has not been created with local credentials yet |

---

## 10. Known Limitations & Remaining Work

1. **Local `.env.local` & `SELECT 1` Verification:** Once `.env.local` is created with `DATABASE_URL` and `DIRECT_URL` pointing to `little_canada_dev`, run `npm run db:test` to confirm the live `SELECT 1` query succeeds.
2. **No Business Schema Yet:** `prisma/schema.prisma` intentionally contains no models or migrations; business models begin in **Phase 1.3**.
3. **Cloudflare Workers Runtime:** `src/lib/db/prisma.ts` targets Node.js (`globalThis` singleton) and will need a Workers-compatible per-request factory when OpenNext is added.
