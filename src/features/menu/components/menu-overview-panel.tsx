"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import {
  fetchMenuOverviewStats,
  type MenuOverviewStats,
} from "@/features/menu/menu-client";

export function MenuOverviewPanel() {
  const [stats, setStats] = useState<MenuOverviewStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const triggerReload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchMenuOverviewStats();
      if (cancelled) return;
      if (!result.ok) {
        setError(result.message);
        setIsLoading(false);
        return;
      }
      setStats(result.data);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Menu Management"
        description="Manage café categories, menu items, pricing, and availability."
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Link href="/admin/menu/categories">
              <Button type="button" variant="secondary" className="h-10">
                Manage Categories
              </Button>
            </Link>
            <Link href="/admin/menu/products">
              <Button type="button" variant="primary" className="h-10">
                Manage Products
              </Button>
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div
          aria-busy="true"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <p className="sr-only">Loading menu overview...</p>
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <Skeleton key={item} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-lc-danger-border bg-lc-danger-bg p-5 text-lc-danger sm:flex-row sm:items-center"
        >
          <p className="text-sm font-medium">{error}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={triggerReload}
          >
            Retry
          </Button>
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Total Categories", value: stats.totalCategories },
              { label: "Total Products", value: stats.totalProducts },
              { label: "Available Products", value: stats.availableProducts },
              {
                label: "Unavailable Products",
                value: stats.unavailableProducts,
              },
              { label: "Active Products", value: stats.activeProducts },
              { label: "Inactive Products", value: stats.inactiveProducts },
            ].map((card) => (
              <Card key={card.label}>
                <CardHeader>
                  <CardDescription className="text-xs font-medium uppercase tracking-wide">
                    {card.label}
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold">
                    {card.value}
                  </CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          {stats.totalCategories === 0 && stats.totalProducts === 0 ? (
            <EmptyState
              title="Your menu is currently empty."
              description="Start by creating a category, then add products to publish your menu."
              action={
                <Link href="/admin/menu/categories">
                  <Button type="button" variant="primary" className="h-10">
                    Create First Category
                  </Button>
                </Link>
              }
            />
          ) : null}
        </>
      ) : null}
    </PageContainer>
  );
}
