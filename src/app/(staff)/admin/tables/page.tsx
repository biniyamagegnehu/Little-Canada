import type { Metadata } from "next";
import { TableManager } from "@/features/tables/components/table-manager";

export const metadata: Metadata = {
  title: "Tables & QR Codes",
};

export default function AdminTablesPage() {
  return <TableManager />;
}
