"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [providerWarning, setProviderWarning] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setSuccessMessage(null);
    setProviderWarning(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: {
          message?: string;
          emailConfigured?: boolean;
          emailSent?: boolean;
        };
        error?: { message?: string };
      } | null;

      if (!response.ok || !json?.success) {
        setError(
          json?.error?.message ??
            "Unable to process your request. Please try again.",
        );
        return;
      }

      if (json.data?.emailConfigured === false) {
        setProviderWarning(
          "Email delivery is not configured on this server (BREVO_API_KEY and BREVO_SENDER_EMAIL are required). No email was sent.",
        );
      } else {
        setSuccessMessage(
          json.data?.message ??
            "If an active administrator account matches that email, a password reset link has been sent.",
        );
      }
      setEmail("");
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-lc-text">
          Reset Administrator Password
        </h1>
        <p className="mt-1 text-sm text-lc-text-secondary">
          Enter your administrator email address to receive a single-use password reset link.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
        >
          {error}
        </div>
      ) : null}

      {providerWarning ? (
        <div
          role="alert"
          className="rounded-xl border border-lc-warning-border bg-lc-warning-bg px-3.5 py-2.5 text-sm font-medium text-lc-warning"
        >
          {providerWarning}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-3.5 py-2.5 text-sm font-medium text-lc-success"
        >
          {successMessage}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">Administrator Email</Label>
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          required
          placeholder="admin@littlecanada.ca"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          className="h-11"
        />
      </div>

      <Button
        type="submit"
        disabled={isSubmitting}
        isLoading={isSubmitting}
        className="h-11 w-full"
      >
        {isSubmitting ? "Sending..." : "Send Reset Link"}
      </Button>

      <p className="border-t border-lc-border pt-4 text-center text-xs text-lc-text-secondary">
        <Link
          href="/login"
          className="font-semibold text-lc-primary hover:text-lc-primary-hover"
        >
          Back to Sign in
        </Link>
      </p>
    </form>
  );
}
