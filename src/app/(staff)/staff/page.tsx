import type { Metadata } from "next";
import { getCurrentUser } from "@/features/auth/auth";

export const metadata: Metadata = {
  title: "Staff Overview",
};

export default async function StaffOverviewPage() {
  const user = await getCurrentUser();

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
          Front of House
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
          Staff Overview
        </h1>
        {user ? (
          <p className="mt-2 text-sm text-[#6B7280]">
            Signed in as{" "}
            <span className="font-semibold text-[#222222]">{user.name}</span> (
            {user.role})
          </p>
        ) : null}
        <p className="mt-4 text-sm leading-relaxed text-[#6B7280]">
          Table management, active table sessions, and offline payment recording
          will be implemented in upcoming phases.
        </p>
      </div>
    </section>
  );
}
