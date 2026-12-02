"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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
    <section className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
            Administration
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
            Menu Management
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Manage café categories, menu items, pricing, and availability.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/menu/categories"
            className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-2.5 text-sm font-semibold text-[#222222] transition-colors hover:bg-[#EAEAEA] focus-visible:outline-2 focus-visible:outline-[#D80621]"
          >
            Manage Categories
          </Link>
          <Link
            href="/admin/menu/products"
            className="inline-flex items-center justify-center rounded-lg bg-[#D80621] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B8051C] focus-visible:outline-2 focus-visible:outline-[#D80621]"
          >
            Manage Products
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
          Loading menu overview...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#D80621]/30 bg-white p-6 sm:flex-row sm:items-center"
        >
          <p className="text-sm font-medium text-[#D80621]">{error}</p>
          <Button type="button" variant="secondary" onClick={triggerReload}>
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
              { label: "Unavailable Products", value: stats.unavailableProducts },
              { label: "Active Products", value: stats.activeProducts },
              { label: "Inactive Products", value: stats.inactiveProducts },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm"
              >
                <p className="text-xs font-medium tracking-wide text-[#6B7280] uppercase">
                  {card.label}
                </p>
                <p className="mt-2 text-3xl font-bold text-[#222222]">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          {stats.totalCategories === 0 && stats.totalProducts === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center">
              <p className="text-sm font-medium text-[#222222]">
                Your menu is currently empty.
              </p>
              <p className="mt-1 text-sm text-[#6B7280]">
                Start by creating a category, then add products to publish your
                menu.
              </p>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
