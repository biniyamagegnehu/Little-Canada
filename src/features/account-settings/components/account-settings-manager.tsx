"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import {
  fetchAccountProfile,
  updateAccountEmail,
  updateAccountPassword,
} from "@/features/account-settings/account-client";
import type { AccountProfileDto } from "@/features/account-settings/types";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function AccountSettingsManager() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Change Email state
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [confirmNewEmail, setConfirmNewEmail] = useState("");
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  // Change Password state
  const [pwCurrentPassword, setPwCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const reload = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetchAccountProfile();
      if (cancelled) return;
      if (!res.ok) {
        setLoadError(res.message);
        setIsLoading(false);
        return;
      }
      setAccount(res.data.account);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingEmail) return;
    setEmailError(null);
    setEmailSuccess(null);

    if (newEmail.trim().toLowerCase() !== confirmNewEmail.trim().toLowerCase()) {
      setEmailError("New email addresses do not match.");
      return;
    }

    setIsSavingEmail(true);
    try {
      const res = await updateAccountEmail({
        currentPassword: emailCurrentPassword,
        newEmail,
        confirmNewEmail,
      });
      if (!res.ok) {
        setEmailError(res.message);
        return;
      }
      setAccount(res.data.account);
      setEmailCurrentPassword("");
      setNewEmail("");
      setConfirmNewEmail("");
      setEmailSuccess(
        `Your email address has been updated to ${res.data.account.email}. Email verification is not configured; use this email next time you sign in.`,
      );
      router.refresh();
    } finally {
      setIsSavingEmail(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingPassword) return;
    setPwError(null);
    setPwSuccess(null);

    if (newPassword !== confirmNewPassword) {
      setPwError("New passwords do not match.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await updateAccountPassword({
        currentPassword: pwCurrentPassword,
        newPassword,
        confirmNewPassword,
      });
      if (!res.ok) {
        setPwError(res.message);
        return;
      }
      setPwCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPwSuccess(
        `Password updated. Revoked ${res.data.revokedSessions} active session(s). Redirecting to sign in...`,
      );
      setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 900);
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Account Settings"
        description="View your administrator profile, update your email address, and change your password."
      />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg p-4 text-sm font-medium text-lc-danger"
        >
          <span>{loadError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : null}

      {isLoading || !account ? (
        <div aria-label="Loading account settings..." className="space-y-4">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Account Information */}
          <Card>
            <CardHeader>
              <CardTitle>Account Information</CardTitle>
              <CardDescription>
                Loaded from your authenticated account record. Your role cannot be changed from this page.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-lc-border bg-lc-surface-muted/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Full Name
                </p>
                <p className="mt-1 text-sm font-semibold text-lc-text">
                  {account.name}
                </p>
              </div>
              <div className="rounded-xl border border-lc-border bg-lc-surface-muted/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Email Address
                </p>
                <p className="mt-1 break-all text-sm font-semibold text-lc-text">
                  {account.email}
                </p>
              </div>
              <div className="rounded-xl border border-lc-border bg-lc-surface-muted/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Assigned Role
                </p>
                <div className="mt-1.5">
                  <Badge variant="primary">{account.role}</Badge>
                </div>
              </div>
              <div className="rounded-xl border border-lc-border bg-lc-surface-muted/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Account Created
                </p>
                <p className="mt-1 text-sm font-semibold text-lc-text">
                  {formatDate(account.createdAt)}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Security */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Change Email */}
            <Card>
              <CardHeader>
                <CardTitle>Change Email Address</CardTitle>
                <CardDescription>
                  Verify your current password to update your sign-in email.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleEmailSubmit} className="space-y-4">
                  {emailError ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm font-medium text-lc-danger"
                    >
                      {emailError}
                    </div>
                  ) : null}
                  {emailSuccess ? (
                    <div
                      role="status"
                      className="rounded-lg border border-lc-success-border bg-lc-success-bg px-3 py-2 text-sm font-medium text-lc-success"
                    >
                      {emailSuccess}
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-email-password">Current Password</Label>
                    <div className="relative">
                      <Input
                        id="acct-email-password"
                        type={showEmailPassword ? "text" : "password"}
                        value={emailCurrentPassword}
                        onChange={(e) => setEmailCurrentPassword(e.target.value)}
                        required
                        disabled={isSavingEmail}
                        className="pr-16"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmailPassword((v) => !v)}
                        className="absolute inset-y-0 right-2 flex items-center px-2 text-xs font-semibold text-lc-text-secondary hover:text-lc-text"
                      >
                        {showEmailPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-new-email">New Email Address</Label>
                    <Input
                      id="acct-new-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      required
                      disabled={isSavingEmail}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-confirm-email">
                      Confirm New Email Address
                    </Label>
                    <Input
                      id="acct-confirm-email"
                      type="email"
                      value={confirmNewEmail}
                      onChange={(e) => setConfirmNewEmail(e.target.value)}
                      required
                      disabled={isSavingEmail}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    className="h-10 w-full sm:w-auto"
                    disabled={isSavingEmail}
                    isLoading={isSavingEmail}
                  >
                    {isSavingEmail ? "Updating..." : "Update Email"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Change Password */}
            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>
                  Updating your password revokes all active sessions and signs you out.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  {pwError ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm font-medium text-lc-danger"
                    >
                      {pwError}
                    </div>
                  ) : null}
                  {pwSuccess ? (
                    <div
                      role="status"
                      className="rounded-lg border border-lc-success-border bg-lc-success-bg px-3 py-2 text-sm font-medium text-lc-success"
                    >
                      {pwSuccess}
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-pw-current">Current Password</Label>
                    <div className="relative">
                      <Input
                        id="acct-pw-current"
                        type={showPasswords ? "text" : "password"}
                        value={pwCurrentPassword}
                        onChange={(e) => setPwCurrentPassword(e.target.value)}
                        required
                        disabled={isSavingPassword}
                        className="pr-16"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((v) => !v)}
                        className="absolute inset-y-0 right-2 flex items-center px-2 text-xs font-semibold text-lc-text-secondary hover:text-lc-text"
                      >
                        {showPasswords ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-pw-new">New Password</Label>
                    <Input
                      id="acct-pw-new"
                      type={showPasswords ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min. 8 chars with letter and number"
                      required
                      disabled={isSavingPassword}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acct-pw-confirm">Confirm New Password</Label>
                    <Input
                      id="acct-pw-confirm"
                      type={showPasswords ? "text" : "password"}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      required
                      disabled={isSavingPassword}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    className="h-10 w-full sm:w-auto"
                    disabled={isSavingPassword}
                    isLoading={isSavingPassword}
                  >
                    {isSavingPassword ? "Updating..." : "Update Password"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
