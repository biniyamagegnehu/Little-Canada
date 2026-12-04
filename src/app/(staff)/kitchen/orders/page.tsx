import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/features/auth/auth";
import { KitchenDashboard } from "@/features/orders/components/kitchen-dashboard";

export const metadata: Metadata = {
  title: "Kitchen Orders",
};

async function KitchenOrdersLoader() {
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

export default function KitchenOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280] shadow-sm">
          Loading kitchen dashboard...
        </div>
      }
    >
      <KitchenOrdersLoader />
    </Suspense>
  );
}
