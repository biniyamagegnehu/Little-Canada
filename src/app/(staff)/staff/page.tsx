import type { Metadata } from "next";
import { getCurrentUser } from "@/features/auth/auth";
import { StaffDashboardOverview } from "@/features/staff/components/staff-dashboard-overview";

export const metadata: Metadata = {
  title: "Staff Overview",
};

export default async function StaffOverviewPage() {
  const user = await getCurrentUser();
  return <StaffDashboardOverview staffName={user?.name ?? "Staff"} />;
}
