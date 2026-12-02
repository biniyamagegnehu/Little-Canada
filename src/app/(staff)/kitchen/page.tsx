import type { Metadata } from "next";
import { getCurrentUser } from "@/features/auth/auth";

export const metadata: Metadata = {
  title: "Kitchen Orders",
};

export default async function KitchenOverviewPage() {
  const user = await getCurrentUser();

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
          Kitchen Display
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
          Kitchen Orders
        </h1>
        {user ? (
          <p className="mt-2 text-sm text-[#6B7280]">
            Signed in as{" "}
            <span className="font-semibold text-[#222222]">{user.name}</span> (
            {user.role})
          </p>
        ) : null}
        <p className="mt-4 text-sm leading-relaxed text-[#6B7280]">
          Live kitchen order queues and preparation status controls will be
          implemented in upcoming phases.
        </p>
      </div>
    </section>
  );
}
