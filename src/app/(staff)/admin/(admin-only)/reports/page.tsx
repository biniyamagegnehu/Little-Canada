import type { Metadata } from "next";
import { ReportsDashboard } from "@/features/reports/components/reports-dashboard";

export const metadata: Metadata = {
  title: "Reports",
};

export default function AdminReportsPage() {
  return <ReportsDashboard />;
}
