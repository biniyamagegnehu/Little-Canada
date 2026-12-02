import type { Metadata } from "next";
import { TableSessionManager } from "@/features/table-sessions/components/table-session-manager";

export const metadata: Metadata = {
  title: "Table Sessions",
};

export default function AdminTableSessionsPage() {
  return <TableSessionManager />;
}
