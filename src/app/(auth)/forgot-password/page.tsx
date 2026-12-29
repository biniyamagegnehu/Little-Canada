import type { Metadata } from "next";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-lc-bg px-4 py-8 text-lc-text sm:py-12">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex justify-center">
            <BrandWordmark subtitle="Burger • Pizza • Café" />
          </div>
          <ForgotPasswordForm />
        </div>
      </div>
    </main>
  );
}
