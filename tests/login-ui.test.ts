import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  loginAndVerifyStaff,
  logoutStaff,
  validateLoginFields,
} from "@/features/auth/login-client";
import { BrandWordmark } from "@/components/shared/brand-wordmark";

describe("Phase 2.5 — Little Canada Staff Login Interface", () => {
  it("renders the Canadian-red branded login page with accessible controls and no registration/reset links", () => {
    const wordmarkHtml = renderToStaticMarkup(
      BrandWordmark({ subtitle: "Burger • Pizza • Café" }),
    );
    assert.ok(wordmarkHtml.includes("Little Canada"));
    assert.ok(wordmarkHtml.includes("Burger • Pizza • Café"));
    assert.ok(wordmarkHtml.includes("text-lc-primary"));

    const pageSource = readFileSync(
      join(process.cwd(), "src", "app", "(auth)", "login", "page.tsx"),
      "utf8",
    );
    const formSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "auth",
        "components",
        "staff-login-form.tsx",
      ),
      "utf8",
    );

    assert.ok(pageSource.includes("redirectIfAuthenticated"));
    assert.ok(pageSource.includes("bg-lc-primary"));
    assert.equal(pageSource.includes("ThemeToggle"), false);
    assert.equal(pageSource.includes("#D80621"), false);
    assert.equal(formSource.includes("#D80621"), false);
    assert.equal(formSource.includes("next phase"), false);
    assert.ok(formSource.includes("Welcome back"));
    assert.ok(formSource.includes("Sign in to your staff account"));
    assert.ok(formSource.includes('type="email"'));
    assert.ok(formSource.includes('showPassword ? "text" : "password"'));
    assert.ok(formSource.includes('aria-label={showPassword ? "Hide password" : "Show password"}'));
    assert.ok(formSource.includes("Sign in"));
    assert.ok(formSource.includes("Authorized staff only"));

    const lowerForm = formSource.toLowerCase();
    assert.equal(lowerForm.includes("register"), false);
    assert.ok(formSource.includes('href="/forgot-password"'));
  });

  it("validates required email/password and invalid email format before submission", () => {
    const empty = validateLoginFields("", "");
    assert.equal(empty.valid, false);
    if (!empty.valid) {
      assert.ok(empty.fieldErrors.email);
      assert.ok(empty.fieldErrors.password);
    }

    const badEmail = validateLoginFields("not-an-email", "secret");
    assert.equal(badEmail.valid, false);
    if (!badEmail.valid) {
      assert.ok(badEmail.fieldErrors.email);
      assert.equal(badEmail.fieldErrors.password, undefined);
    }

    const valid = validateLoginFields("  Staff@LittleCanada.CA ", "secret");
    assert.equal(valid.valid, true);
    if (valid.valid) {
      assert.equal(valid.data.email, "staff@littlecanada.ca");
      assert.equal(valid.data.password, "secret");
    }
  });

  it("executes login -> /api/auth/me verification -> logout flow with same-origin credentials", async () => {
    const calls: Array<{ url: string; method: string; credentials?: string }> =
      [];
    let hasSession = false;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, credentials: init?.credentials });

      if (url === "/api/auth/login") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          email?: string;
          password?: string;
        };
        if (body.password !== "ValidPass#2026") {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "Invalid email or password.",
              },
            }),
            { status: 401, headers: { "content-type": "application/json" } },
          );
        }
        hasSession = true;
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "u1",
                name: "Cafe Staff",
                email: body.email,
                role: "STAFF",
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url === "/api/auth/me") {
        if (!hasSession) {
          return new Response(
            JSON.stringify({
              success: false,
              error: { code: "UNAUTHORIZED", message: "Authentication required." },
            }),
            { status: 401, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "u1",
                name: "Cafe Staff",
                email: "staff@littlecanada.ca",
                role: "STAFF",
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url === "/api/auth/logout") {
        hasSession = false;
        return new Response(
          JSON.stringify({ success: true, data: { loggedOut: true } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    // Invalid credentials -> generic 401, does not call /api/auth/me
    const failed = await loginAndVerifyStaff(
      { email: "staff@littlecanada.ca", password: "WrongPassword!" },
      mockFetch,
    );
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.message, "Invalid email or password.");
    }
    assert.equal(calls.length, 1);

    // Valid credentials -> POST /api/auth/login followed by GET /api/auth/me
    const succeeded = await loginAndVerifyStaff(
      { email: "staff@littlecanada.ca", password: "ValidPass#2026" },
      mockFetch,
    );
    assert.equal(succeeded.ok, true);
    if (succeeded.ok) {
      assert.equal(succeeded.user.email, "staff@littlecanada.ca");
      assert.equal(succeeded.user.role, "STAFF");
    }
    assert.equal(calls[1]?.url, "/api/auth/login");
    assert.equal(calls[1]?.credentials, "same-origin");
    assert.equal(calls[2]?.url, "/api/auth/me");
    assert.equal(calls[2]?.credentials, "same-origin");

    // Logout
    const loggedOut = await logoutStaff(mockFetch);
    assert.equal(loggedOut, true);
    assert.equal(hasSession, false);
  });

  it("handles network failures safely without throwing", async () => {
    const failingFetch: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const result = await loginAndVerifyStaff(
      { email: "staff@littlecanada.ca", password: "secret" },
      failingFetch,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(
        result.message,
        "Network error. Please check your connection and try again.",
      );
    }
  });

  it("includes duplicate-submission guard, loading state, and password visibility toggle", () => {
    const formSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "auth",
        "components",
        "staff-login-form.tsx",
      ),
      "utf8",
    );

    assert.ok(formSource.includes("submittingRef.current"));
    assert.ok(formSource.includes("disabled={isSubmitting}"));
    assert.ok(formSource.includes("Signing in..."));
    assert.ok(formSource.includes('showPassword ? "text" : "password"'));
  });
});
