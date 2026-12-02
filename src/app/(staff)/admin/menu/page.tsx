import type { Metadata } from "next";
import { MenuOverviewPanel } from "@/features/menu/components/menu-overview-panel";

export const metadata: Metadata = {
  title: "Menu Management",
};

export default function AdminMenuOverviewPage() {
  return <MenuOverviewPanel />;
}
