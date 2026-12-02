import type { ReactNode } from "react";
import { ProtectedRoleLayout } from "@/components/shared/protected-role-layout";
import { ROLE_POLICIES } from "@/features/auth/permissions";

export default function AdminTableSessionsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ProtectedRoleLayout allowedRoles={ROLE_POLICIES.TABLES_AND_SESSIONS}>
      {children}
    </ProtectedRoleLayout>
  );
}
