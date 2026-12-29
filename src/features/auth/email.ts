import "server-only";
import { BrevoClient, BrevoError } from "@getbrevo/brevo";

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  messageId?: string;
  error?: string;
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

export interface BrevoEmailPayload {
  sender: { email: string; name: string };
  to: Array<{ email: string; name?: string }>;
  subject: string;
  htmlContent: string;
  textContent: string;
}

export type BrevoSendFn = (
  apiKey: string,
  payload: BrevoEmailPayload,
) => Promise<{ messageId?: string }>;

const EMAIL_SIMPLE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Reads and validates server-only Brevo configuration from environment variables.
 * Never logs or exposes credentials.
 */
export function getBrevoConfig(
  env: NodeJS.ProcessEnv = process.env,
): { ok: true; config: BrevoConfig } | { ok: false; error: string } {
  const apiKey = env.BREVO_API_KEY?.trim() ?? "";
  const senderEmail = env.BREVO_SENDER_EMAIL?.trim() ?? "";
  const senderName = env.BREVO_SENDER_NAME?.trim() || "Little Canada";

  if (!apiKey) {
    return {
      ok: false,
      error: "Brevo API key is not configured (BREVO_API_KEY).",
    };
  }

  if (apiKey.startsWith("xsmtpsib-")) {
    return {
      ok: false,
      error:
        "BREVO_API_KEY is an SMTP key (xsmtpsib-...). Please use a Brevo API key (xkeysib-...) from SMTP & API → API Keys.",
    };
  }

  if (!senderEmail || !EMAIL_SIMPLE_REGEX.test(senderEmail)) {
    return {
      ok: false,
      error:
        "Brevo sender email is missing or invalid (BREVO_SENDER_EMAIL).",
    };
  }

  return {
    ok: true,
    config: { apiKey, senderEmail, senderName },
  };
}

export function isEmailProviderConfigured(): boolean {
  return getBrevoConfig().ok;
}

function buildResetPasswordHtml(params: {
  recipientName: string;
  resetUrl: string;
  expiresMinutes: number;
}): string {
  const safeName = escapeHtml(params.recipientName);
  const safeUrl = escapeHtml(params.resetUrl);
  const minutes = Math.max(1, Math.round(params.expiresMinutes));

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Reset Your Little Canada Password</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#111827;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="height:6px;background-color:#c62828;font-size:0;line-height:0;">&nbsp;</td>
      </tr>
      <tr>
        <td style="padding:32px 28px;">
          <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#c62828;">
            Little Canada
          </p>
          <h1 style="margin:0 0 16px 0;font-size:22px;font-weight:700;line-height:1.3;color:#111827;">
            Reset Your Administrator Password
          </h1>
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">
            Hello ${safeName},
          </p>
          <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
            We received a request to reset the password for your Little Canada administrator account. Click the button below to choose a new password. This link is single-use and expires in <strong>${minutes} minutes</strong>.
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;">
            <tr>
              <td style="border-radius:10px;background-color:#c62828;">
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">
                  Reset Password
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#64748b;">
            If the button does not work, copy and paste this link into your browser:
          </p>
          <p style="margin:0 0 24px 0;font-size:12px;line-height:1.5;word-break:break-all;color:#111827;">
            <a href="${safeUrl}" style="color:#c62828;text-decoration:underline;">${safeUrl}</a>
          </p>
          <p style="margin:0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.5;color:#64748b;">
            If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildResetPasswordText(params: {
  recipientName: string;
  resetUrl: string;
  expiresMinutes: number;
}): string {
  const minutes = Math.max(1, Math.round(params.expiresMinutes));
  return [
    `Hello ${params.recipientName},`,
    "",
    "We received a request to reset the password for your Little Canada administrator account.",
    `Use this single-use link within ${minutes} minutes:`,
    params.resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.",
  ].join("\n");
}

async function defaultBrevoSend(
  apiKey: string,
  payload: BrevoEmailPayload,
): Promise<{ messageId?: string }> {
  const client = new BrevoClient({ apiKey });
  const response = await client.transactionalEmails.sendTransacEmail({
    sender: payload.sender,
    to: payload.to,
    subject: payload.subject,
    htmlContent: payload.htmlContent,
    textContent: payload.textContent,
  });
  return {
    messageId:
      typeof response === "object" && response !== null && "messageId" in response
        ? String((response as { messageId?: unknown }).messageId ?? "")
        : undefined,
  };
}

/**
 * Sends a branded Little Canada ADMIN password-reset email via Brevo.
 * Never logs API keys, reset tokens, or full reset URLs.
 */
export async function sendPasswordResetEmail(
  params: {
    to: string;
    recipientName: string;
    resetUrl: string;
    expiresMinutes: number;
  },
  options?: {
    env?: NodeJS.ProcessEnv;
    sendFn?: BrevoSendFn;
  },
): Promise<EmailSendResult> {
  const configResult = getBrevoConfig(options?.env);
  if (!configResult.ok) {
    return {
      sent: false,
      configured: false,
      error: configResult.error,
    };
  }

  const { apiKey, senderEmail, senderName } = configResult.config;
  const payload: BrevoEmailPayload = {
    sender: { email: senderEmail, name: senderName },
    to: [{ email: params.to, name: params.recipientName }],
    subject: "Little Canada — Reset Your Administrator Password",
    htmlContent: buildResetPasswordHtml(params),
    textContent: buildResetPasswordText(params),
  };

  const sendFn = options?.sendFn ?? defaultBrevoSend;

  try {
    const result = await sendFn(apiKey, payload);
    return {
      sent: true,
      configured: true,
      ...(result.messageId ? { messageId: result.messageId } : {}),
    };
  } catch (error) {
    if (error instanceof BrevoError) {
      return {
        sent: false,
        configured: true,
        error: `Brevo API error (${error.statusCode ?? "unknown"}).`,
      };
    }
    return {
      sent: false,
      configured: true,
      error: "Failed to send email through Brevo.",
    };
  }
}
