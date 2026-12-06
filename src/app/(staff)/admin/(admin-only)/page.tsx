import type { Metadata } from "next";
import { getCurrentUser } from "@/features/auth/auth";
import { AdminDashboardOverview } from "@/features/admin/components/admin-dashboard-overview";

export const metadata: Metadata = {
  title: "Admin Overview",
};

export default async function AdminOverviewPage() {
  const user = await getCurrentUser();

  return <AdminDashboardOverview staffName={user?.name ?? "Administrator"} />;
}
