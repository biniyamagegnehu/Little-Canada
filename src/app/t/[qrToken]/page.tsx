import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerOrderExperience } from "@/features/orders/components/customer-order-experience";

export const metadata: Metadata = {
  title: "Table Ordering",
  robots: { index: false, follow: false },
};

interface TableOrderPageProps {
  params: Promise<{ qrToken: string }>;
}

async function TableOrderLoader({ params }: TableOrderPageProps) {
  const { qrToken } = await params;
  return <CustomerOrderExperience qrToken={qrToken} />;
}

export default function TableOrderPage({ params }: TableOrderPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-lc-bg text-sm text-lc-text-secondary">
          Loading table ordering...
        </div>
      }
    >
      <TableOrderLoader params={params} />
    </Suspense>
  );
}
