import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { StaffLoginForm } from "@/features/auth/components/staff-login-form";
import { redirectIfAuthenticated } from "@/features/auth/route-guard";

export const metadata: Metadata = {
  title: "Staff Sign In",
  description: "Sign in to your Little Canada staff account.",
};

async function LoginAuthGate() {
  await connection();
  await redirectIfAuthenticated();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-10 text-[#222222]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="px-6 py-8 sm:px-8">
          <div className="mb-8">
            <BrandWordmark subtitle="Burger • Pizza • Café" />
          </div>
          <StaffLoginForm />
        </div>
      </div>
    </main>
  );
}

export default function StaffLoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-white text-sm text-[#6B7280]">
          Loading...
        </main>
      }
    >
      <LoginAuthGate />
    </Suspense>
  );
}
