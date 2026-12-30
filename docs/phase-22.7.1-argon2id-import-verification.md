# Phase 22.7.1 — Argon2id Hash Import Compatibility Verification

**Date:** 2026-12-29  
**Follow-up to:** `docs/phase-22.7-supabase-auth-feasibility-audit.md`  
**Audit Mode:** Strictly read-only (no code, schema, migrations, env, dependencies, Supabase users, or Git state modified; **no real password hashes exposed**)

---

## 1. Existing Little Canada Argon2 Configuration (Verified)

Inspected `src/features/auth/password.ts`, `package.json`, and verified output structure using a locally generated **dummy** password:

| Property | Value |
|---|---|
| Package | `argon2` (`^0.45.2`) |
| Algorithm | `argon2id` |
| PHC version | `v=19` (`0x13`) |
| Memory cost (`m`) | `19456` KiB (19 MiB) |
| Time cost (`t`) | `2` |
| Parallelism (`p`) | `1` |
| PHC parts | `6` (`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`) |
| Salt length | `22` unpadded base64 chars (~16 bytes) |
| Hash length | `43` unpadded base64 chars (~32 bytes) |
| Optional `keyid=` / `data=` | **None** |

---

## 2. Supabase Auth `password_hash` Support & Exact Comparison

Per official Supabase Auth documentation and `supabase/auth` (`internal/crypto/password.go`), `supabase.auth.admin.createUser({ email, password_hash, email_confirm: true })` supports importing existing **bcrypt**, **scrypt**, **Argon2i**, and **Argon2id** PHC hashes:

| Requirement | Supabase Auth (`gotrue`) | Little Canada Output | Match? |
|---|---|---|---|
| Algorithm | `argon2i` or `argon2id` (not `argon2d`) | `argon2id` | **YES** |
| PHC Version | Must be `v=19` | `v=19` | **YES** |
| Format | `$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt>$<hash>` | Exact 6-part PHC string | **YES** |
| `m`, `t`, `p` params | Supported | `m=19456,t=2,p=1` | **YES** |
| Base64 encoding | Unpadded standard base64 | 22-char salt, 43-char hash (no `=`) | **YES** |
| `data=` parameter | **Not supported** | Absent | **YES** |
| `keyid=` parameter | **Not supported** | Absent | **YES** |

> **Correction to Phase 22.7:** Phase 22.7 incorrectly stated that Argon2id hashes could not be imported into Supabase Auth. Verified official documentation and GoTrue source confirm **direct `password_hash` import IS supported** for Little Canada's exact PHC format.

---

## 3. Identity Mapping (`User.id`)

- Current `prisma/schema.prisma` defines `User.id` as `String @id @default(cuid())` (**CUID**, not UUID).
- Supabase Auth `auth.users.id` is strictly a **UUID**.
- **Therefore:** `User.id` **cannot** be reused as the Supabase Auth user ID. Keep `User.id` unchanged (preserving all `TableSession`, `Payment`, `AuditLog`, and `StaffSession` foreign keys) and add a nullable unique `supabaseAuthUserId String? @unique` column during the future migration phase.

---

## 4. Password Lifecycle After Import

| Event | Algorithm Used | Notes |
|---|---|---|
| Existing migrated user signs in (`signInWithPassword`) | Verified against imported **Argon2id** hash | No forced password reset required |
| Migrated user changes password | Newly hashed by Supabase Auth (**bcrypt** default) | Handled server-side via Admin API |
| Admin resets staff password | Newly hashed by Supabase Auth (**bcrypt** default) | Revoke all `StaffSession` rows |
| New staff account created | Hashed by Supabase Auth (**bcrypt** default) | Created with `email_confirm: true` |

---

## 5. Migration & Security Risks

- **Hash import failure / format mismatch:** Test **one dummy Argon2id user** against the real Supabase project before running a batch migration.
- **Duplicate emails:** Look up existing Supabase users by email first; fail safely rather than overwriting accounts.
- **Inactive accounts:** Import inactive `users` (`isActive: false`) with Supabase `ban_duration` / banned state so they cannot sign in.
- **Partial creation:** Wrap DB linking cleanly; delete newly created Supabase Auth user if updating `users.supabaseAuthUserId` fails.
- **Service-role secret & hash handling:** Never log, print, commit, or expose `passwordHash` or `SUPABASE_SERVICE_ROLE_KEY`. Store the service-role key strictly as a server-only secret.
- **Rollback:** Retain `users.passwordHash` until production login/reset/management are verified; clear it only after sign-off.

---

## 6. Official Documentation References

- Supabase Auth Admin `createUser` (`password_hash`): https://supabase.com/docs/reference/javascript/auth-admin-createuser
- Supabase Auth GoTrue crypto parser (`internal/crypto/password.go`): https://github.com/supabase/auth

---

## 7. Final Verdict

**COMPATIBLE** — Little Canada's exact `argon2id` PHC format (`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`, no `data=`/`keyid=`) **matches** Supabase Auth's `password_hash` requirements and can be imported **without forcing staff password resets**. Run one dummy-user import + `signInWithPassword` smoke test against the real Supabase project before migrating real accounts.
