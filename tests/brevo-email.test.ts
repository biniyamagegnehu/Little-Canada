import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getBrevoConfig,
  sendPasswordResetEmail,
  type BrevoEmailPayload,
} from "@/features/auth/email";

describe("Phase 18 — Brevo Transactional Email Service", () => {
  const validEnv = {
    NODE_ENV: "test",
    BREVO_API_KEY: "xkeysib-test-key-placeholder",
    BREVO_SENDER_EMAIL: "noreply@littlecanada.example",
    BREVO_SENDER_NAME: "Little Canada Café",
  } as NodeJS.ProcessEnv;

  it("rejects missing API key and invalid sender email safely", async () => {
    assert.equal(getBrevoConfig({ NODE_ENV: "test" } as NodeJS.ProcessEnv).ok, false);

    const noKeyRes = await sendPasswordResetEmail(
      {
        to: "admin@littlecanada.example",
        recipientName: "Admin",
        resetUrl: "http://localhost:3000/reset-password?token=abc123",
        expiresMinutes: 30,
      },
      {
        env: {
          NODE_ENV: "test",
          BREVO_SENDER_EMAIL: "noreply@littlecanada.example",
        } as NodeJS.ProcessEnv,
      },
    );
    assert.equal(noKeyRes.configured, false);
    assert.equal(noKeyRes.sent, false);

    const badSenderRes = await sendPasswordResetEmail(
      {
        to: "admin@littlecanada.example",
        recipientName: "Admin",
        resetUrl: "http://localhost:3000/reset-password?token=abc123",
        expiresMinutes: 30,
      },
      {
        env: {
          NODE_ENV: "test",
          BREVO_API_KEY: "xkeysib-test",
          BREVO_SENDER_EMAIL: "not-an-email",
        } as NodeJS.ProcessEnv,
      },
    );
    assert.equal(badSenderRes.configured, false);
    assert.equal(badSenderRes.sent, false);
  });

  it("sends branded HTML and plain-text email through Brevo sender config and escapes HTML", async () => {
    let capturedApiKey = "";
    let capturedPayload: BrevoEmailPayload | null = null;

    const res = await sendPasswordResetEmail(
      {
        to: "admin@littlecanada.example",
        recipientName: 'Alex <Admin>',
        resetUrl: "https://littlecanada.example/reset-password?token=secureTok123",
        expiresMinutes: 30,
      },
      {
        env: validEnv,
        sendFn: async (apiKey, payload) => {
          capturedApiKey = apiKey;
          capturedPayload = payload;
          return { messageId: "<msg-001@brevo>" };
        },
      },
    );

    assert.equal(res.configured, true);
    assert.equal(res.sent, true);
    assert.equal(res.messageId, "<msg-001@brevo>");
    assert.equal(capturedApiKey, "xkeysib-test-key-placeholder");
    assert.ok(capturedPayload);
    const payload = capturedPayload as BrevoEmailPayload;
    assert.equal(payload.sender.email, "noreply@littlecanada.example");
    assert.equal(payload.sender.name, "Little Canada Café");
    assert.ok(payload.htmlContent.includes("Little Canada"));
    assert.ok(payload.htmlContent.includes("Reset Password"));
    assert.ok(payload.htmlContent.includes("30 minutes"));
    assert.ok(payload.htmlContent.includes("Alex &lt;Admin&gt;"));
    assert.equal(payload.htmlContent.includes("Alex <Admin>"), false);
    assert.ok(payload.textContent.includes("secureTok123"));
  });

  it("handles Brevo API failures without claiming email was sent", async () => {
    const res = await sendPasswordResetEmail(
      {
        to: "admin@littlecanada.example",
        recipientName: "Admin",
        resetUrl: "https://littlecanada.example/reset-password?token=tok",
        expiresMinutes: 30,
      },
      {
        env: validEnv,
        sendFn: async () => {
          throw new Error("Unauthorized");
        },
      },
    );

    assert.equal(res.configured, true);
    assert.equal(res.sent, false);
    assert.ok(res.error);
  });
});
