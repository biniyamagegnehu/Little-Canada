import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import type { UserRole } from "@/generated/prisma/enums";
import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { StaffShell } from "@/components/shared/staff-shell";
import { getNavItemsForRole } from "@/features/auth/navigation";
import { requirePageRole } from "@/features/auth/route-guard";
import { toSafeStaffUser } from "@/features/auth/types";

interface ProtectedRoleLayoutProps {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}

async function ProtectedRoleGate({
  allowedRoles,
  children,
}: ProtectedRoleLayoutProps) {
  await connection();
  const access = await requirePageRole(allowedRoles);
  const safeUser = toSafeStaffUser(access.user);

  if (access.status === "forbidden") {
    return <AccessDeniedCard user={safeUser} />;
  }

  return (
    <StaffShell user={safeUser} navItems={getNavItemsForRole(safeUser.role)}>
      {children}
    </StaffShell>
  );
}

export function ProtectedRoleLayout({
  allowedRoles,
  children,
}: ProtectedRoleLayoutProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-lc-bg text-sm text-lc-text-secondary">
          Verifying staff session...
        </div>
      }
    >
      <ProtectedRoleGate allowedRoles={allowedRoles}>
        {children}
      </ProtectedRoleGate>
    </Suspense>
  );
}
