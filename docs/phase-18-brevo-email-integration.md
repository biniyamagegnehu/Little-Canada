# Phase 18 — Brevo Transactional Email Integration

## 1. Implementation Summary
- Replaced the Resend adapter in `src/features/auth/email.ts` with the official **`@getbrevo/brevo`** SDK (`v6.5.0`, `BrevoClient` → `client.transactionalEmails.sendTransacEmail`).
- Preserved all existing ADMIN Forgot Password security controls unchanged (`src/features/auth/password-reset.ts`): CSPRNG tokens, SHA-256 hash storage, 30-minute expiration, atomic single-use claim in `$transaction`, Argon2id password hashing, full session revocation, rate limiting, `AuditLog` entries, and generic anti-enumeration responses.
- Sends a responsive **Little Canada** branded HTML email (Canadian red `#c62828` accent, white card, charcoal text, clear **Reset Password** button, copyable URL, expiration duration, and ignore notice) plus a plain-text fallback.
- Never logs API keys, raw reset tokens, or complete reset URLs.

---

## 2. Files Changed
- `package.json` / `package-lock.json` — Installed `@getbrevo/brevo`.
- `src/features/auth/email.ts` — Brevo server-only email service (`getBrevoConfig`, `isEmailProviderConfigured`, `sendPasswordResetEmail`).
- `src/features/auth/components/forgot-password-form.tsx` — Updated unconfigured warning text to mention `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`.
- `.env.example` — Added `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME`.
- `tests/brevo-email.test.ts` — Unit tests covering success, missing API key, invalid sender, Brevo API error, and HTML/text email content.
- `docs/phase-18-brevo-email-integration.md` — This setup and verification report.

---

## 3. Environment Configuration
Add these variables to `.env.local` (never commit real secrets):

```env
BREVO_API_KEY="your_brevo_api_key"
BREVO_SENDER_EMAIL="no-reply@yourdomain.com"
BREVO_SENDER_NAME="Little Canada"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

---

## 4. Brevo Setup Guide
1. **Create a Brevo account:** Sign up at [https://www.brevo.com](https://www.brevo.com).
2. **Verify sender email or domain:**
   - Go to **Senders, Domains & Dedicated IPs** → **Senders** (for quick single-email verification) or **Domains** (recommended for production DNS SPF/DKIM).
   - Complete verification for the exact address you will use in `BREVO_SENDER_EMAIL`.
3. **Generate an API key:**
   - Go to **SMTP & API** → **API Keys** → **Generate a new API key**.
   - Copy the key immediately (it is shown only once).
4. **Configure locally:**
   - Set `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, and `NEXT_PUBLIC_APP_URL` in `.env.local`.
   - Restart `npm run dev` so Next.js reloads server environment variables.
5. **Test transactional email delivery:**
   - Visit `http://localhost:3000/forgot-password`.
   - Submit an active `ADMIN` account's email address.
   - Check the inbox (and spam folder) and Brevo **Transactional → Logs** dashboard.
   - Open the link, set a new password, and confirm old sessions are revoked and the new password signs in cleanly.

---

## 5. Verification Status
- **Automated API integration & unit tests:** Tested with mocked Brevo client responses (`tests/brevo-email.test.ts` and `tests/forgot-password-and-etb.test.ts`).
- **Actual live email delivery:** **Requires manual verification** once valid `BREVO_API_KEY` and a verified `BREVO_SENDER_EMAIL` are configured in `.env.local`.
