import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { StaffLoginForm } from "@/features/auth/components/staff-login-form";
import { redirectIfAuthenticated } from "@/features/auth/route-guard";

export const metadata: Metadata = {
  title: "Staff Sign In",
  description: "Sign in to your Little Canada staff account.",
  robots: { index: false, follow: false },
};

async function LoginAuthGate() {
  await connection();
  await redirectIfAuthenticated();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-lc-bg px-4 py-8 text-lc-text sm:py-12">
      <div className="mb-4 flex w-full max-w-md justify-end">
        <ThemeToggle variant="cycle" />
      </div>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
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
        <main className="flex min-h-screen items-center justify-center bg-lc-bg text-sm text-lc-text-secondary">
          Loading...
        </main>
      }
    >
      <LoginAuthGate />
    </Suspense>
  );
}
