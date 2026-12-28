"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/spinner";
import {
  createAdminStaffRequest,
  fetchAdminStaff,
  resetAdminStaffPasswordRequest,
  setAdminStaffStatusRequest,
  updateAdminStaffRequest,
} from "@/features/staff-management/staff-client";
import type {
  AdminStaffMemberDto,
  AdminStaffStatsDto,
  ManageableStaffRole,
  StaffPaginationMeta,
} from "@/features/staff-management/types";

const EMPTY_STATS: AdminStaffStatsDto = {
  total: 0,
  active: 0,
  inactive: 0,
  staffCount: 0,
  kitchenCount: 0,
};

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function StaffManager() {
  const [items, setItems] = useState<AdminStaffMemberDto[]>([]);
  const [stats, setStats] = useState<AdminStaffStatsDto>(EMPTY_STATS);
  const [pagination, setPagination] = useState<StaffPaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | ManageableStaffRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "true" | "false">("all");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Create form state
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] = useState<ManageableStaffRole>("STAFF");
  const [createPassword, setCreatePassword] = useState("");
  const [createConfirm, setCreateConfirm] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Edit dialog state
  const [editTarget, setEditTarget] = useState<AdminStaffMemberDto | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<ManageableStaffRole>("STAFF");
  const [editError, setEditError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Deactivate / Activate confirmation dialog state
  const [statusTarget, setStatusTarget] = useState<AdminStaffMemberDto | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Reset password dialog state
  const [resetTarget, setResetTarget] = useState<AdminStaffMemberDto | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const submittingRef = useRef(false);

  const reload = useCallback(() => {
    setIsLoading(true);
    setListError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetchAdminStaff({
        search,
        role: roleFilter,
        isActive: statusFilter,
        page,
        pageSize: 20,
      });
      if (cancelled) return;
      if (!res.ok) {
        setListError(res.message);
        setIsLoading(false);
        return;
      }
      setItems(res.data.items);
      setStats(res.data.stats);
      setPagination(res.data.pagination);
      setListError(null);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [search, roleFilter, statusFilter, page, refreshKey]);

  function openCreateDialog() {
    setCreateName("");
    setCreateEmail("");
    setCreateRole("STAFF");
    setCreatePassword("");
    setCreateConfirm("");
    setCreateError(null);
    setCreateOpen(true);
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setCreateError(null);

    if (createPassword !== createConfirm) {
      setCreateError("Passwords do not match.");
      return;
    }

    submittingRef.current = true;
    setIsCreating(true);
    try {
      const res = await createAdminStaffRequest({
        name: createName,
        email: createEmail,
        role: createRole,
        password: createPassword,
        confirmPassword: createConfirm,
      });
      if (!res.ok) {
        setCreateError(res.message);
        return;
      }
      setCreateOpen(false);
      setFeedback(`Created ${res.data.staff.role} account for ${res.data.staff.name}.`);
      reload();
    } finally {
      submittingRef.current = false;
      setIsCreating(false);
    }
  }

  function openEditDialog(member: AdminStaffMemberDto) {
    setEditTarget(member);
    setEditName(member.name);
    setEditEmail(member.email);
    setEditRole(member.role);
    setEditError(null);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget || submittingRef.current) return;
    setEditError(null);

    submittingRef.current = true;
    setIsEditing(true);
    try {
      const res = await updateAdminStaffRequest(editTarget.id, {
        name: editName,
        email: editEmail,
        role: editRole,
      });
      if (!res.ok) {
        setEditError(res.message);
        return;
      }
      const roleNote =
        editTarget.role !== res.data.staff.role
          ? " Active sessions were revoked so the new role takes effect immediately."
          : "";
      setEditTarget(null);
      setFeedback(`Updated account for ${res.data.staff.name}.${roleNote}`);
      reload();
    } finally {
      submittingRef.current = false;
      setIsEditing(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget || isUpdatingStatus) return;
    setStatusError(null);
    setIsUpdatingStatus(true);
    const nextActive = !statusTarget.isActive;
    try {
      const res = await setAdminStaffStatusRequest(statusTarget.id, nextActive);
      if (!res.ok) {
        setStatusError(res.message);
        return;
      }
      setStatusTarget(null);
      setFeedback(
        nextActive
          ? `Reactivated ${res.data.staff.name}.`
          : `Deactivated ${res.data.staff.name} and revoked ${res.data.revokedSessions} active session(s).`,
      );
      reload();
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  function openResetDialog(member: AdminStaffMemberDto) {
    setResetTarget(member);
    setResetPassword("");
    setResetConfirm("");
    setResetError(null);
  }

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget || submittingRef.current) return;
    setResetError(null);
    if (resetPassword !== resetConfirm) {
      setResetError("Passwords do not match.");
      return;
    }

    submittingRef.current = true;
    setIsResetting(true);
    try {
      const res = await resetAdminStaffPasswordRequest(resetTarget.id, {
        password: resetPassword,
        confirmPassword: resetConfirm,
      });
      if (!res.ok) {
        setResetError(res.message);
        return;
      }
      setResetTarget(null);
      setFeedback(
        `Password reset for ${res.data.staff.name}. Revoked ${res.data.revokedSessions} active session(s).`,
      );
      reload();
    } finally {
      submittingRef.current = false;
      setIsResetting(false);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Staff Accounts"
        description="Create and manage STAFF and KITCHEN accounts, update roles, reset passwords, and deactivate access."
        actions={
          <Button type="button" onClick={openCreateDialog} className="h-10">
            Add Staff Account
          </Button>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-4 py-3 text-sm font-medium text-lc-success shadow-xs"
        >
          {feedback}
        </div>
      ) : null}

      {/* Real DB Overview Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-lc-text-secondary">Total Accounts</p>
            <p className="mt-1 text-2xl font-bold text-lc-text">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-lc-text-secondary">Active</p>
            <p className="mt-1 text-2xl font-bold text-lc-success">{stats.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-lc-text-secondary">Inactive</p>
            <p className="mt-1 text-2xl font-bold text-lc-danger">{stats.inactive}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-lc-text-secondary">STAFF</p>
            <p className="mt-1 text-2xl font-bold text-lc-text">{stats.staffCount}</p>
          </CardContent>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-lc-text-secondary">KITCHEN</p>
            <p className="mt-1 text-2xl font-bold text-lc-text">{stats.kitchenCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:flex-row">
        <div className="flex-1">
          <Label htmlFor="staff-search" className="sr-only">
            Search staff
          </Label>
          <Input
            id="staff-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email..."
          />
        </div>
        <div className="sm:w-40">
          <Label htmlFor="staff-role-filter" className="sr-only">
            Filter by role
          </Label>
          <Select
            id="staff-role-filter"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as "all" | ManageableStaffRole);
              setPage(1);
            }}
          >
            <option value="all">All roles</option>
            <option value="STAFF">STAFF</option>
            <option value="KITCHEN">KITCHEN</option>
          </Select>
        </div>
        <div className="sm:w-40">
          <Label htmlFor="staff-status-filter" className="sr-only">
            Filter by status
          </Label>
          <Select
            id="staff-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "true" | "false");
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="true">Active only</option>
            <option value="false">Inactive only</option>
          </Select>
        </div>
      </div>

      {listError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg p-4 text-sm font-medium text-lc-danger"
        >
          <span>{listError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div aria-label="Loading staff accounts..." className="space-y-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No staff accounts found."
          description="Create a STAFF or KITCHEN account to get started, or adjust your filters."
        />
      ) : (
        <div className="space-y-3">
          {items.map((member) => (
            <div
              key={member.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-lc-border bg-lc-surface p-5 shadow-sm lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-lc-text">
                    {member.name}
                  </h3>
                  <Badge variant="info">{member.role}</Badge>
                  <Badge variant={member.isActive ? "success" : "danger"}>
                    {member.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="truncate text-sm text-lc-text-secondary">
                  {member.email}
                </p>
                <p className="text-xs text-lc-text-secondary">
                  Created {formatDate(member.createdAt)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditDialog(member)}
                  className="h-9"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openResetDialog(member)}
                  className="h-9"
                >
                  Reset Password
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={
                    member.isActive
                      ? "h-9 text-lc-danger hover:bg-lc-danger-bg hover:text-lc-danger"
                      : "h-9 text-lc-success hover:bg-lc-success-bg hover:text-lc-success"
                  }
                  onClick={() => {
                    setStatusError(null);
                    setStatusTarget(member);
                  }}
                >
                  {member.isActive ? "Deactivate" : "Reactivate"}
                </Button>
              </div>
            </div>
          ))}

          {pagination.totalPages > 1 ? (
            <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-lc-border bg-lc-surface px-4 py-3 text-sm sm:flex-row">
              <span className="text-lc-text-secondary">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Create Staff Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        titleId="create-staff-title"
        maxWidth="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="create-staff-title" className="text-lg font-bold text-lc-text">
                Create Staff Account
              </h2>
              <p className="text-xs text-lc-text-secondary">
                Only STAFF and KITCHEN accounts can be created here.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => setCreateOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text"
            >
              ✕
            </button>
          </div>

          {createError ? (
            <div role="alert" className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm text-lc-danger">
              {createError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="create-staff-name">Full Name</Label>
            <Input
              id="create-staff-name"
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              required
              disabled={isCreating}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-staff-email">Email Address</Label>
            <Input
              id="create-staff-email"
              type="email"
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              required
              disabled={isCreating}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-staff-role">Role</Label>
            <Select
              id="create-staff-role"
              value={createRole}
              onChange={(e) => setCreateRole(e.target.value as ManageableStaffRole)}
              disabled={isCreating}
            >
              <option value="STAFF">STAFF</option>
              <option value="KITCHEN">KITCHEN</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-staff-password">Password</Label>
            <Input
              id="create-staff-password"
              type="password"
              value={createPassword}
              onChange={(e) => setCreatePassword(e.target.value)}
              placeholder="Min. 8 chars with letter and number"
              required
              disabled={isCreating}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-staff-confirm">Confirm Password</Label>
            <Input
              id="create-staff-confirm"
              type="password"
              value={createConfirm}
              onChange={(e) => setCreateConfirm(e.target.value)}
              required
              disabled={isCreating}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button type="submit" disabled={isCreating} isLoading={isCreating}>
              {isCreating ? "Creating..." : "Create Account"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Staff Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        titleId="edit-staff-title"
        maxWidth="md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="edit-staff-title" className="text-lg font-bold text-lc-text">
                Edit Staff Account
              </h2>
              <p className="text-xs text-lc-text-secondary">
                Changing a user&apos;s role immediately revokes their active sessions.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => setEditTarget(null)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text"
            >
              ✕
            </button>
          </div>

          {editError ? (
            <div role="alert" className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm text-lc-danger">
              {editError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="edit-staff-name">Full Name</Label>
            <Input
              id="edit-staff-name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              disabled={isEditing}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-staff-email">Email Address</Label>
            <Input
              id="edit-staff-email"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              required
              disabled={isEditing}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-staff-role">Role</Label>
            <Select
              id="edit-staff-role"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as ManageableStaffRole)}
              disabled={isEditing}
            >
              <option value="STAFF">STAFF</option>
              <option value="KITCHEN">KITCHEN</option>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditTarget(null)} disabled={isEditing}>
              Cancel
            </Button>
            <Button type="submit" disabled={isEditing} isLoading={isEditing}>
              {isEditing ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Deactivate / Reactivate Confirmation Dialog */}
      <Dialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        titleId="status-staff-title"
        maxWidth="sm"
      >
        {statusTarget ? (
          <div className="space-y-4 p-5 sm:p-6">
            <h2 id="status-staff-title" className="text-lg font-bold text-lc-text">
              {statusTarget.isActive ? "Deactivate account?" : "Reactivate account?"}
            </h2>
            <p className="text-sm text-lc-text-secondary">
              {statusTarget.isActive
                ? `${statusTarget.name} (${statusTarget.email}) will be signed out immediately and prevented from logging in until reactivated. Historical orders, payments, and audit logs are preserved.`
                : `${statusTarget.name} (${statusTarget.email}) will be able to sign in again with their ${statusTarget.role} role.`}
            </p>
            {statusError ? (
              <div role="alert" className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm text-lc-danger">
                {statusError}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStatusTarget(null)}
                disabled={isUpdatingStatus}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={statusTarget.isActive ? "danger" : "primary"}
                onClick={handleConfirmStatus}
                disabled={isUpdatingStatus}
                isLoading={isUpdatingStatus}
              >
                {statusTarget.isActive ? "Deactivate" : "Reactivate"}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        titleId="reset-staff-password-title"
        maxWidth="md"
      >
        <form onSubmit={handleResetSubmit} className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="reset-staff-password-title" className="text-lg font-bold text-lc-text">
                Reset Password
              </h2>
              <p className="text-xs text-lc-text-secondary">
                Set a new password for {resetTarget?.name}. Email delivery is not configured, so share it securely offline. All active sessions will be revoked.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => setResetTarget(null)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text"
            >
              ✕
            </button>
          </div>

          {resetError ? (
            <div role="alert" className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm text-lc-danger">
              {resetError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password">New Password</Label>
            <Input
              id="reset-new-password"
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="Min. 8 chars with letter and number"
              required
              disabled={isResetting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password">Confirm New Password</Label>
            <Input
              id="reset-confirm-password"
              type="password"
              value={resetConfirm}
              onChange={(e) => setResetConfirm(e.target.value)}
              required
              disabled={isResetting}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setResetTarget(null)} disabled={isResetting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isResetting} isLoading={isResetting}>
              {isResetting ? "Resetting..." : "Reset Password"}
            </Button>
          </div>
        </form>
      </Dialog>
    </PageContainer>
  );
}
