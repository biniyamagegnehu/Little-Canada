import type { Metadata } from "next";
import { StaffManager } from "@/features/staff-management/components/staff-manager";

export const metadata: Metadata = {
  title: "Staff Accounts",
};

export default function AdminStaffManagementPage() {
  return <StaffManager />;
}
