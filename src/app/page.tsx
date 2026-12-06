import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Card, CardContent } from "@/components/ui/card";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-lc-bg px-6 py-16 font-sans text-lc-text">
      <div className="mb-4 flex w-full max-w-md justify-end">
        <ThemeToggle variant="cycle" />
      </div>
      <Card className="w-full max-w-md overflow-hidden text-center">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <CardContent className="space-y-4 p-8">
          <BrandWordmark subtitle="QR-Based Table Ordering System" />
          <p className="text-sm text-lc-text-secondary">
            Scan a table QR code to order, or sign in through the staff portal.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
