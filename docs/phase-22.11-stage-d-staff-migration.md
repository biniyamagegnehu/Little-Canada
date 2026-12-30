# Phase 22.11 — Stage D: Existing Staff Account Migration

**Date:** 2026-12-29  
**Project:** Little Canada  
**Previous approval:** Phase 22.10 — Stage C approved  
**Final Recommendation:** **`READY FOR STAGE D EXECUTION REVIEW`**  
**Execution status:** Script implemented, unit-tested, and **dry-run verified only**. Real migration (`--execute`) was **NOT** run.

---

## 1. Files Created

- `src/features/auth/staff-migration.ts` — reusable core migration module (`isValidLittleCanadaArgon2idHash`, `migrateStaffToSupabaseAuth`).
- `scripts/migrate-staff-to-supabase.ts` — CLI entry point defaulting to `--dry-run`; requires explicit `--execute` for any writes.
- `tests/phase-22-11-stage-d-staff-migration.test.ts` — isolated mocked-Supabase & mocked-Prisma test suite.
- `docs/phase-22.11-stage-d-staff-migration.md` — this report.

---

## 2. Migration Script Design & Safety Rules

- **Default mode:** `dry-run` (`execute: false`). Passing both `--dry-run` and `--execute` exits with code `1`.
- **Account selection:** Reads `User` rows with `role IN ('ADMIN', 'STAFF', 'KITCHEN')`.
- **Eligibility rules (skips cleanly with explicit reason):**
  - Already linked (`supabaseAuthUserId !== null`) → `skipped_already_linked`
  - Invalid email format → `skipped_invalid_email`
  - Missing `passwordHash` → `skipped_missing_hash`
  - Non-matching Argon2id PHC hash (must be exact 6-part `$argon2id$v=19$m=19456,t=2,p=1$<16B>$<32B>`, no `data=`/`keyid=`) → `skipped_invalid_hash`
- **Password hash import:** Passes existing `passwordHash` via `password_hash` to Supabase Auth Admin API — no temporary passwords, no forced resets, never logs hashes, and **preserves `users.passwordHash`** in PostgreSQL for rollback safety.
- **Inactive accounts:** Created with `ban_duration: "876000h"` (`banned: !user.isActive`). PostgreSQL `isActive` remains authoritative.
- **Idempotency & recovery:**
  - Stores `supabaseAuthUserId` via atomic conditional `updateMany({ where: { id, supabaseAuthUserId: null }, data: { supabaseAuthUserId } })`.
  - Never auto-links existing Supabase identities by matching email (`409`/`422` → `failed_conflict`, flagged for manual reconciliation).
  - Never blindly retries after a timeout (`504` → `failed_timeout_unknown`, flagged for manual reconciliation).
  - If PostgreSQL mapping fails after Supabase creation succeeds, attempts compensating `deleteSupabaseAuthUser()` (`failed_pg_mapping_compensated`); if compensation fails, flags `failed_needs_reconciliation` with the orphaned `supabaseAuthUserId`.

---

## 3. Usage

```powershell
# Safe read-only preview (default)
npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --dry-run

# Real migration (DO NOT RUN until explicitly approved)
npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --execute
```

---

## 4. Safe Dry-Run Output Summary (Local Dev PostgreSQL)

- **Mode:** `dry-run` (0 Supabase API calls, 0 PostgreSQL writes)
- **Scanned:** `4`
- **AlreadyLinked:** `1`
- **EligibleActive:** `3` (`1 ADMIN`, `1 STAFF`, `1 KITCHEN` — all valid Argon2id hashes)
- **EligibleInactive:** `0`
- **SkippedInvalid:** `0`
- **Migrated:** `0` | **Failed:** `0` | **NeedsReconciliation:** `0`

> **Finding caught by dry-run:** 1 leftover local test row (`cmy93tiy5000czwwlbk1ap8b7`, `p2210_orphan_1798572821326_v07ha5@littlecanada.local`, mock UUID `22222222-2222-4222-8222-222222222222`) remained from the Stage C orphan test where `auditLog.create` failed after `user.create`. The migration script safely skipped it as `skipped_already_linked`. Recommend deleting that test row from local dev before executing the real migration.

---

## 5. Verification & Test Results

| Check | Command | Result | Exit Code |
|---|---|---|---:|
| TypeScript | `npx tsc --noEmit` | **0 errors** | **0** |
| ESLint | `npm run lint` | **0 errors** | **0** |
| Stage D migration tests | `npx tsx --conditions=react-server --test tests/phase-22-11-stage-d-staff-migration.test.ts` | **4 / 4 passed** | **0** |
| Dry-run against local DB | `npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --dry-run` | **Passed** (0 writes) | **0** |
| Auth regression | `npm run test:auth` | **6 / 6 passed** | **0** |

---

## 6. Confirmations & Next Step

- **Zero** real Supabase Auth users created, modified, banned, unbanned, or deleted.
- **Zero** PostgreSQL staff records modified.
- **Zero** schema, env, dependency, Argon2, or Git changes.
- **Final Recommendation:** **`READY FOR STAGE D EXECUTION REVIEW`** — Stopping here and awaiting explicit approval before running `--execute`.
