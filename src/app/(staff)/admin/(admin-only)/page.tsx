import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/features/auth/auth";

export const metadata: Metadata = {
  title: "Admin Overview",
};

export default async function AdminOverviewPage() {
  const user = await getCurrentUser();

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
          Administration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
          Admin Overview
        </h1>
        {user ? (
          <p className="mt-2 text-sm text-[#6B7280]">
            Signed in as{" "}
            <span className="font-semibold text-[#222222]">{user.name}</span> (
            {user.role})
          </p>
        ) : null}
        <p className="mt-4 text-sm leading-relaxed text-[#6B7280]">
          Menu management, tables, table sessions, payments, reports, and staff
          management features will be implemented in upcoming phases.
        </p>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#E5E7EB] pt-5">
          <Link
            href="/staff"
            className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#EAEAEA] focus-visible:outline-2 focus-visible:outline-[#D80621]"
          >
            Open Staff Workspace
          </Link>
          <Link
            href="/kitchen"
            className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-2 text-sm font-medium text-[#222222] transition-colors hover:bg-[#EAEAEA] focus-visible:outline-2 focus-visible:outline-[#D80621]"
          >
            Open Kitchen Workspace
          </Link>
        </div>
      </div>
    </section>
  );
}
