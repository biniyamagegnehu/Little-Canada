import type { ReactNode } from "react";
import { ProtectedRoleLayout } from "@/components/shared/protected-role-layout";
import { ROLE_POLICIES } from "@/features/auth/permissions";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoleLayout allowedRoles={ROLE_POLICIES.SYSTEM_ADMIN}>
      {children}
    </ProtectedRoleLayout>
  );
}
