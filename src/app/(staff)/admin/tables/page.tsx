import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/features/auth/auth";
import { TableManager } from "@/features/tables/components/table-manager";

export const metadata: Metadata = {
  title: "Tables & QR Codes",
};

async function TableManagerLoader() {
  const user = await getCurrentUser();
  return <TableManager canManageTables={user?.role === "ADMIN"} />;
}

export default function AdminTablesPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center text-sm text-lc-text-secondary shadow-sm">
          Loading tables...
        </div>
      }
    >
      <TableManagerLoader />
    </Suspense>
  );
}
