import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/features/auth/auth";
import { KitchenDashboard } from "@/features/orders/components/kitchen-dashboard";

export const metadata: Metadata = {
  title: "Kitchen Orders",
};

async function KitchenDashboardLoader() {
  const user = await getCurrentUser();
  const canManageStatus =
    user?.role === "ADMIN" || user?.role === "KITCHEN";

  return (
    <KitchenDashboard
      canManageStatus={canManageStatus}
      staffName={user?.name}
      staffRole={user?.role}
    />
  );
}

export default function KitchenOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center text-sm text-lc-text-secondary shadow-sm">
          Loading kitchen dashboard...
        </div>
      }
    >
      <KitchenDashboardLoader />
    </Suspense>
  );
}
