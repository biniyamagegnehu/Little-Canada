import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerOrderTracker } from "@/features/orders/components/customer-order-tracker";

export const metadata: Metadata = {
  title: "Order Tracking",
  robots: { index: false, follow: false },
};

interface TrackOrderPageProps {
  params: Promise<{ token: string }>;
}

async function TrackOrderLoader({ params }: TrackOrderPageProps) {
  const { token } = await params;
  return <CustomerOrderTracker token={token} />;
}

export default function TrackOrderPage({ params }: TrackOrderPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-lc-bg text-sm text-lc-text-secondary">
          Loading order tracker...
        </div>
      }
    >
      <TrackOrderLoader params={params} />
    </Suspense>
  );
}
