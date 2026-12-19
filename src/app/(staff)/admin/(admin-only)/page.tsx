import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboardOverview } from "@/features/admin/components/admin-dashboard-overview";
import { getCurrentUser } from "@/features/auth/auth";

export const metadata: Metadata = {
  title: "Admin Overview",
};

async function AdminOverviewLoader() {
  const user = await getCurrentUser();
  return <AdminDashboardOverview staffName={user?.name ?? "Administrator"} />;
}

export default function AdminOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center text-sm text-lc-text-secondary shadow-sm">
          Loading admin overview...
        </div>
      }
    >
      <AdminOverviewLoader />
    </Suspense>
  );
}
