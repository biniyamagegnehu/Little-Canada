import type { ReactNode } from "react";
import { PublicFooter } from "@/features/public-site/components/public-footer";
import { PublicNavbar } from "@/features/public-site/components/public-navbar";

export default function PublicSiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-lc-bg text-lc-text">
      <PublicNavbar />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
