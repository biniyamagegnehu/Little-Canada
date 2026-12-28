import type { Metadata } from "next";
import { AccountSettingsManager } from "@/features/account-settings/components/account-settings-manager";

export const metadata: Metadata = {
  title: "Account Settings",
};

export default function AdminAccountSettingsPage() {
  return <AccountSettingsManager />;
}
