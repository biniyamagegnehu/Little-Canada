"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setSuccess(null);

    if (!token) {
      setError("Reset token is missing. Please use the link from your email.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });

      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: { reset?: boolean; revokedSessions?: number };
        error?: { message?: string };
      } | null;

      if (!response.ok || !json?.success) {
        setError(
          json?.error?.message ??
            "This reset link is invalid, expired, or has already been used.",
        );
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setSuccess(
        "Your password has been reset and all previous sessions were signed out. Redirecting to sign in...",
      );
      setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 1200);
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
          Set New Password
        </h1>
        <p className="mt-1 text-sm text-lc-text-secondary">
          Choose a strong new password for your administrator account.
        </p>
      </div>

      {!token ? (
        <div
          role="alert"
          className="rounded-xl border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
        >
          Missing reset token. Please request a new password reset link.
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
        >
          {error}
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-3.5 py-2.5 text-sm font-medium text-lc-success"
        >
          {success}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="reset-password">New Password</Label>
        <div className="relative">
          <Input
            id="reset-password"
            type={showPasswords ? "text" : "password"}
            required
            placeholder="Min. 8 chars with letter and number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isSubmitting || !token}
            className="h-11 pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="absolute inset-y-1.5 right-1.5 rounded-md px-2.5 text-xs font-medium text-lc-text-secondary hover:bg-lc-surface-elevated hover:text-lc-text"
          >
            {showPasswords ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reset-confirm-password">Confirm New Password</Label>
        <Input
          id="reset-confirm-password"
          type={showPasswords ? "text" : "password"}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={isSubmitting || !token}
          className="h-11"
        />
      </div>

      <Button
        type="submit"
        disabled={isSubmitting || !token}
        isLoading={isSubmitting}
        className="h-11 w-full"
      >
        {isSubmitting ? "Resetting..." : "Reset Password"}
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
