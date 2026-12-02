import type { ReactNode } from "react";
import { ProtectedRoleLayout } from "@/components/shared/protected-role-layout";
import { ROLE_POLICIES } from "@/features/auth/permissions";

export default function KitchenLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoleLayout allowedRoles={ROLE_POLICIES.KITCHEN_OPERATIONS}>
      {children}
    </ProtectedRoleLayout>
  );
}
