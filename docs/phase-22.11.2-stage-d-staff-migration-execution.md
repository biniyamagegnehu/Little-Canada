# Phase 22.11.2 — Controlled Stage D Staff Migration Execution

**Date:** 2026-12-29  
**Project:** Little Canada  
**Environment:** Local PostgreSQL (`little_canada_dev`) + Hosted Supabase Auth test project (`*.supabase.co`, project ref redacted)  
**Final Verdict:** **`SUCCESSFULLY MIGRATED`** *(real correct-password login smoke test pending manual check by user without sharing credentials)*

---

## 1. Pre-Execution Checks

- Read `docs/phase-22.11-stage-d-staff-migration.md` and `docs/phase-22.11.1-pre-execution-safety-audit.md`.
- Verified `DATABASE_URL` points to local `little_canada_dev`.
- Verified `SUPABASE_URL` points to hosted `*.supabase.co` (ref redacted).
- Verified `SUPABASE_SERVICE_ROLE_KEY` is server-only (`NEXT_PUBLIC_` absent).
- Confirmed leftover Stage C test row `cmy93tiy5000czwwlbk1ap8b7` remained untouched with `0` FK references.
- Final `--dry-run` (exit `0`):
  - `Scanned=4 AlreadyLinked=1 EligibleActive=3 EligibleInactive=0 SkippedInvalid=0 Migrated=0 Failed=0 NeedsReconciliation=0`

---

## 2. Actual Migration Execution

Command:
```powershell
npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --execute
```
- **Exit code:** **`0`**
- **Summary:** `Scanned=4 AlreadyLinked=1 EligibleActive=3 EligibleInactive=0 SkippedInvalid=0 Migrated=3 Failed=0 NeedsReconciliation=0`

| Role | PostgreSQL `User.id` (unchanged) | Supabase Auth UUID | Status |
|---|---|---|---|
| `ADMIN` | `cmx9a2qlb00006swl4vws0ohh` | `36176495-b77c-4000-8144-3ad236109eaf` | `migrated_active` |
| `STAFF` | `cmy7nh8kz00034owl0ggn3m6e` | `142610e2-1d71-487d-8e62-5a8fbf73217a` | `migrated_active` |
| `KITCHEN` | `cmy7nqi7300074owlhwne9br5` | `e63073c9-9de7-411d-b992-2ee7539b645b` | `migrated_active` |
| `STAFF` *(leftover Stage C test row)* | `cmy93tiy5000czwwlbk1ap8b7` | `22222222-2222-4222-8222-222222222222` | `skipped_already_linked` *(untouched)* |

---

## 3. Post-Execution Verification

### PostgreSQL
- All 3 migrated rows retain original `User.id`, `email`, `role`, `isActive: true`, and preserved non-null `passwordHash`.
- All 3 `supabaseAuthUserId` values are valid, unique UUIDs.
- Leftover test row `cmy93tiy5000czwwlbk1ap8b7` remained untouched.

### Supabase Auth (Admin API read-only checks)
| Role | `GET /admin/users/:id` | ID Match | Email Match | Confirmed | Banned | Email Count (No Duplicates) | Wrong-Password Check |
|---|---|---:|---:|---:|---:|---:|---|
| `ADMIN` | HTTP `200` | `true` | `true` | `true` | `false` | `1` | Rejected (`HTTP 400`) |
| `STAFF` | HTTP `200` | `true` | `true` | `true` | `false` | `1` | Rejected (`HTTP 400`) |
| `KITCHEN` | HTTP `200` | `true` | `true` | `true` | `false` | `1` | Rejected (`HTTP 400`) |

### Authentication Smoke Test Note
- **Wrong-password rejection:** **Verified** for all 3 accounts (`HTTP 400`).
- **Correct-password login:** **Pending manual user test** (real staff passwords were not requested or exposed). Please test logging in via `/login` for `ADMIN`, `STAFF`, and `KITCHEN` before proceeding to Stage E / F.

---

## 4. Regression Test Results

*(Note: this repository uses `node:test` via `tsx --test`, not `vitest`.)*

| Check | Command | Result | Exit Code |
|---|---|---|---:|
| TypeScript | `npx tsc --noEmit` | **0 errors** | **0** |
| ESLint | `npm run lint` | **0 errors** | **0** |
| Stage D migration tests | `npx tsx --conditions=react-server --test tests/phase-22-11-stage-d-staff-migration.test.ts` | **4 / 4 passed** | **0** |
| Auth regression | `npm run test:auth` | **6 / 6 passed** | **0** |

---

## 5. Failed, Skipped & Reconciliation Cases

- **Failed:** `0`
- **Reconciliation cases:** `0`
- **Skipped:** `1` (`cmy93tiy5000czwwlbk1ap8b7` leftover Stage C test record, untouched as instructed).

---

## 6. Stopping Point & Confirmations

- Zero secrets, passwords, hashes, access tokens, or refresh tokens printed or recorded.
- Legacy `passwordHash` and Argon2 remain intact for rollback safety.
- No Prisma schema, migrations, env files, dependencies, or Git state modified.
- **Stopping after Stage D execution.** Next recommended step: manually test `/login` for all 3 roles, then approve **Stage E / Stage F**.
