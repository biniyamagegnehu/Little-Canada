"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loginAndVerifyStaff,
  logoutStaff,
  validateLoginFields,
  type LoginFieldErrors,
} from "@/features/auth/login-client";
import { getRoleHomeRoute } from "@/features/auth/navigation";
import type { SafeStaffUser } from "@/features/auth/types";

export function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authenticatedUser, setAuthenticatedUser] =
    useState<SafeStaffUser | null>(null);

  const submittingRef = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    setFormError(null);
    const validation = validateLoginFields(email, password);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await loginAndVerifyStaff(validation.data);
      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      setPassword("");
      setAuthenticatedUser(result.user);
      router.replace(getRoleHomeRoute(result.user.role));
      router.refresh();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleSignOut() {
    await logoutStaff();
    setAuthenticatedUser(null);
    setFormError(null);
  }

  if (authenticatedUser) {
    return (
      <div className="space-y-5" data-testid="login-success-state">
        <div className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] p-4">
          <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
            Signed in
          </p>
          <p className="mt-1 text-base font-semibold text-[#222222]">
            {authenticatedUser.name}
          </p>
          <p className="text-sm text-[#6B7280]">{authenticatedUser.email}</p>
          <p className="mt-2 inline-block rounded bg-white px-2 py-0.5 text-xs font-medium text-[#222222] ring-1 ring-[#E5E7EB]">
            Role: {authenticatedUser.role}
          </p>
        </div>

        <p className="text-xs leading-relaxed text-[#6B7280]">
          Your staff session is active. Protected staff workspace routes will be
          connected in the next phase.
        </p>

        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={handleSignOut}
        >
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#222222]">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Sign in to your staff account
        </p>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#D80621]/30 bg-[#D80621]/5 px-3.5 py-2.5 text-sm font-medium text-[#D80621]"
        >
          {formError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="staff-email">Email</Label>
        <Input
          id="staff-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="staff@littlecanada.ca"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hasError={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? "staff-email-error" : undefined}
          disabled={isSubmitting}
        />
        {fieldErrors.email ? (
          <p
            id="staff-email-error"
            role="alert"
            className="text-xs font-medium text-[#D80621]"
          >
            {fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="staff-password">Password</Label>
        <div className="relative">
          <Input
            id="staff-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hasError={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? "staff-password-error" : undefined
            }
            disabled={isSubmitting}
            className="pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            disabled={isSubmitting}
            className="absolute inset-y-1 right-1.5 rounded px-2.5 text-xs font-medium text-[#6B7280] hover:bg-white hover:text-[#222222] focus-visible:outline-2 focus-visible:outline-[#D80621] disabled:opacity-60"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.password ? (
          <p
            id="staff-password-error"
            role="alert"
            className="text-xs font-medium text-[#D80621]"
          >
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>

      <p className="border-t border-[#E5E7EB] pt-4 text-center text-xs text-[#6B7280]">
        Authorized staff only
      </p>
    </form>
  );
}
