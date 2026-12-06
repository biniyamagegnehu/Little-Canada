import Link from "next/link";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { getRoleHomeRoute } from "@/features/auth/navigation";
import type { SafeStaffUser } from "@/features/auth/types";

interface AccessDeniedCardProps {
  user: SafeStaffUser;
}

export function AccessDeniedCard({ user }: AccessDeniedCardProps) {
  const homeRoute = getRoleHomeRoute(user.role);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-lc-bg px-4 py-10 text-lc-text">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <div className="space-y-4 px-6 py-8 text-center sm:px-8">
          <BrandWordmark subtitle="Access Restricted" />
          <h1 className="text-xl font-semibold text-lc-text">
            Access Denied (403)
          </h1>
          <p className="text-sm text-lc-text-secondary">
            Your account ({user.role}) does not have permission to view this
            section.
          </p>
          <Link
            href={homeRoute}
            className="inline-flex w-full items-center justify-center rounded-lg bg-lc-primary px-4 py-2.5 text-sm font-semibold text-lc-primary-foreground transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
          >
            Go to my workspace
          </Link>
        </div>
      </div>
    </main>
  );
}
